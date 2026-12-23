"""Sandbox-only redemption orchestration; never enables real-money fulfillment."""
import asyncio
from apple_purchase import verify_purchase

class FulfillmentUnavailable(RuntimeError):
    pass

async def redeem_sandbox(signed_transaction, *, verifier, account_id, credit_rpc):
    purchase = await asyncio.to_thread(
        verify_purchase, signed_transaction, verifier=verifier,
        account_id=account_id, environment="Sandbox",
    )
    result = await credit_rpc("mia_grant_apple_test_credits", {
        "p_user_id": str(purchase.account_id),
        "p_environment": "Sandbox",
        "p_transaction_id": purchase.transaction_id,
    })
    if result not in ("sandbox_granted", "already_recorded"):
        # In particular, never acknowledge a sandbox call as a real-credit grant.
        raise FulfillmentUnavailable("Unexpected purchase ledger response")
    return {
        "environment": "Sandbox",
        "status": result,
        "credits_granted": 3 if result == "sandbox_granted" else 0,
        "finish_transaction": True,
    }
