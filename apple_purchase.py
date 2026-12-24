"""Staged App Store consumable verification. Not wired to a public route.

The verifier MUST be constructed server-side with Apple's trusted roots,
online checks enabled, the expected environment/bundle and production app ID.
Never accept a verifier or decoded transaction from a client.
"""
from dataclasses import dataclass
from uuid import UUID
import logging

logger = logging.getLogger(__name__)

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
        try:
            tx = verifier.verify_and_decode_signed_transaction(signed_transaction)
        except Exception as exc:
            # Fixed status names only, never log the signed payload or exception text.
            status = getattr(getattr(exc, "status", None), "name", None)
            if status not in ("OK", "VERIFICATION_FAILURE", "RETRYABLE_VERIFICATION_FAILURE",
                              "INVALID_APP_IDENTIFIER", "INVALID_ENVIRONMENT",
                              "INVALID_CHAIN_LENGTH", "INVALID_CERTIFICATE",
                              "INVALID_CHAIN", "INVALID_JWT"):
                status = "OTHER"
            logger.warning("Apple sandbox verification: signature check failed (%s)", status)
            raise
        try:
            token = UUID(str(tx.appAccountToken))
        except (ValueError, AttributeError, TypeError):
            logger.warning("Apple sandbox verification: missing or invalid app account token")
            raise
        checks = (
            ("bundle", tx.bundleId == BUNDLE_ID),
            ("product", tx.productId == PRODUCT_ID),
            ("environment", _value(tx.environment) == environment),
            ("type", _value(tx.type) == "Consumable"),
            ("ownership", _value(tx.inAppOwnershipType) == "PURCHASED"),
            ("quantity", type(tx.quantity) is int and tx.quantity == 1),
            ("revocation", tx.revocationDate is None),
            ("account", token == account),
            ("transaction_id", isinstance(tx.transactionId, str)
                and tx.transactionId.isascii() and tx.transactionId.isdigit()
                and 1 <= len(tx.transactionId) <= 64),
        )
        failed = [name for name, passed in checks if not passed]
        if failed:
            logger.warning("Apple sandbox verification: rejected fields %s", ",".join(failed))
            raise InvalidPurchase("Transaction not eligible")
        return VerifiedPurchase(tx.transactionId, account, environment, CREDITS)
    except InvalidPurchase:
        raise
    except Exception:
        # Never expose signed payload, verifier error contents, or account IDs.
        logger.warning("Apple sandbox verification: transaction could not be decoded or validated")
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
