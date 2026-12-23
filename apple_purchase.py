"""Staged App Store consumable verification. Not wired to a public route.

The verifier MUST be constructed server-side with Apple's trusted roots,
online checks enabled, the expected environment/bundle and production app ID.
Never accept a verifier or decoded transaction from a client.
"""
from dataclasses import dataclass
from uuid import UUID

BUNDLE_ID = "com.miahomeai.mobile"
PRODUCT_ID = "com.miahomeai.mobile.credits3"
CREDITS = 3

class InvalidPurchase(ValueError):
    pass

@dataclass(frozen=True)
class VerifiedPurchase:
    transaction_id: str
    account_id: UUID
    environment: str
    credits: int

def _value(value):
    return getattr(value, "value", value)

def verify_purchase(signed_transaction, *, verifier, account_id, environment):
    """Verify Apple's signature then validate fulfillment eligibility.

    Caller must supply authenticated account UUID, not a user-submitted UUID.
    Result is not a credit grant: an atomic, unique transaction ledger is required.
    Sandbox grants must never be written to the production credit balance.
    """
    if environment not in ("Sandbox", "Production"):
        raise InvalidPurchase("Unsupported purchase environment")
    if not isinstance(signed_transaction, str) or not 1 <= len(signed_transaction) <= 32768:
        raise InvalidPurchase("Invalid transaction")
    try:
        account = UUID(str(account_id))
        tx = verifier.verify_and_decode_signed_transaction(signed_transaction)
        token = UUID(str(tx.appAccountToken))
        if (
            tx.bundleId != BUNDLE_ID or tx.productId != PRODUCT_ID
            or _value(tx.environment) != environment
            or _value(tx.type) != "Consumable"
            or _value(tx.inAppOwnershipType) != "PURCHASED"
            or type(tx.quantity) is not int or tx.quantity != 1
            or tx.revocationDate is not None or token != account
            or not isinstance(tx.transactionId, str)
            or not tx.transactionId.isascii() or not tx.transactionId.isdigit()
            or not 1 <= len(tx.transactionId) <= 64
        ):
            raise InvalidPurchase("Transaction not eligible")
        return VerifiedPurchase(tx.transactionId, account, environment, CREDITS)
    except InvalidPurchase:
        raise
    except Exception:
        # Never expose signed payload, verifier error contents, or account IDs.
        raise InvalidPurchase("Unable to verify transaction") from None

def build_verifier(*, root_certificates, environment):
    """Production and sandbox objects are separate and configured by the server."""
    from appstoreserverlibrary.models.Environment import Environment
    from appstoreserverlibrary.signed_data_verifier import SignedDataVerifier
    if environment not in ("Production", "Sandbox") or not root_certificates:
        raise InvalidPurchase("Verification is not configured")
    return SignedDataVerifier(
        root_certificates, True,
        Environment.PRODUCTION if environment == "Production" else Environment.SANDBOX,
        BUNDLE_ID, 6845186047 if environment == "Production" else None,
    )
