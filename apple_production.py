"""Gated production Apple IAP fulfillment; never accepts sandbox transactions."""
import asyncio
import base64
import hashlib
import json
import logging
import os
from pathlib import Path
from fastapi import APIRouter, Header, HTTPException, Request
from apple_purchase import build_verifier, verify_purchase, InvalidPurchase

logger = logging.getLogger(__name__)
PRODUCTION_SUPABASE_URL = "https://tmyuhplzbjxpwkatxrpp.supabase.co"
ROOT_CERT_SHA256 = "63343abfb89a6a03ebb57e9b3f5fa7be7c4f5c756f3017b3a8c488c3653e9179"

def apple_root_certificates():
    path = Path(__file__).parent / "release-prep" / "apple-root-g3.der.b64"
    root = base64.b64decode(path.read_text().strip(), validate=True)
    if hashlib.sha256(root).hexdigest() != ROOT_CERT_SHA256:
        raise ValueError("Unexpected Apple root certificate")
    return [root]

def production_configured():
    return (os.getenv("MIA_ENABLE_APPLE_PRODUCTION_REDEMPTION") == "true"
            and os.getenv("MIA_DEPLOYMENT_ENV") == "production"
            and os.getenv("MIA_ENABLE_APPLE_SANDBOX_REDEMPTION") != "true"
            and os.getenv("SUPABASE_URL", "").rstrip("/") == PRODUCTION_SUPABASE_URL
            and bool(os.getenv("SUPABASE_SECRET_KEY"))
            and bool(os.getenv("SUPABASE_PUBLISHABLE_KEY")))

def production_verifier():
    return build_verifier(root_certificates=apple_root_certificates(), environment="Production")

def log_verifier_readiness():
    try:
        production_verifier()
        logger.info("Apple production verifier ready; redemption enabled=%s", production_configured())
    except Exception:
        logger.error("Apple production verifier unavailable; redemption must fail closed")

async def redeem_production(signed_transaction, *, verifier, account_id, credit_rpc):
    purchase = await asyncio.to_thread(verify_purchase, signed_transaction,
        verifier=verifier, account_id=account_id, environment="Production")
    status = await credit_rpc("mia_grant_apple_production_credits", {
        "p_user_id": str(purchase.account_id),
        "p_environment": "Production",
        "p_transaction_id": purchase.transaction_id,
    })
    if status not in ("production_granted", "already_recorded"):
        raise HTTPException(503, "Unable to record Apple transaction.")
    return {"environment": "Production", "status": status,
            "credits_granted": 3 if status == "production_granted" else 0,
            "finish_transaction": True}

def production_apple_router(*, verified_customer, credit_rpc, pending_deletion):
    router = APIRouter()

    @router.get("/api/apple/production/status")
    async def status(authorization: str | None = Header(default=None)):
        customer = await verified_customer(authorization)
        if not production_configured():
            return {"production_enabled": False}
        try:
            if await pending_deletion(customer):
                return {"production_enabled": False}
            production_verifier()
        except Exception:
            return {"production_enabled": False}
        return {"production_enabled": True}

    @router.post("/api/apple/production/redeem")
    async def redeem(request: Request, authorization: str | None = Header(default=None)):
        if not production_configured():
            raise HTTPException(503, "Apple production purchases are not enabled.")
        customer = await verified_customer(authorization)
        raw = bytearray()
        async for chunk in request.stream():
            if len(raw) + len(chunk) > 40_000:
                raise HTTPException(413, "Transaction payload too large.")
            raw.extend(chunk)
        try:
            body = json.loads(raw)
            if not isinstance(body, dict) or set(body) != {"signed_transaction"}:
                raise ValueError()
            signed = body["signed_transaction"]
            if not isinstance(signed, str) or not 1 <= len(signed) <= 32768:
                raise ValueError()
        except (ValueError, UnicodeError):
            raise HTTPException(400, "Invalid transaction payload.") from None
        try:
            verifier = production_verifier()
        except Exception:
            raise HTTPException(503, "Apple purchase verification unavailable.") from None
        try:
            return await redeem_production(signed, verifier=verifier,
                account_id=customer["user_id"], credit_rpc=credit_rpc)
        except InvalidPurchase:
            raise HTTPException(400, "Unable to verify Apple transaction.") from None

    return router
