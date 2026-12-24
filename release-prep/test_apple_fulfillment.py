import unittest
from types import SimpleNamespace
from unittest.mock import AsyncMock, Mock
from uuid import uuid4
from apple_purchase import BUNDLE_ID, PRODUCT_ID, InvalidPurchase
from apple_fulfillment import redeem_sandbox, FulfillmentUnavailable

class SandboxRedemptionTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.user = uuid4()
        self.verifier = Mock(spec=["verify_and_decode_transaction"])
        self.tx = SimpleNamespace(
            bundleId=BUNDLE_ID, productId=PRODUCT_ID, environment="Sandbox",
            type="Consumable", inAppOwnershipType="PURCHASED", quantity=1,
            revocationDate=None, appAccountToken=str(self.user), transactionId="1234",
        )
        self.verifier.verify_and_decode_transaction.return_value = self.tx
        self.rpc = AsyncMock(return_value="sandbox_granted")

    async def redeem(self):
        return await redeem_sandbox("signed-fixture", verifier=self.verifier,
            account_id=self.user, credit_rpc=self.rpc)

    async def test_sandbox_records_without_real_credits(self):
        result = await self.redeem()
        self.assertEqual(result, {"environment":"Sandbox","status":"sandbox_granted",
            "credits_granted":3,"finish_transaction":True})
        self.rpc.assert_awaited_once_with("mia_grant_apple_test_credits", {
            "p_user_id":str(self.user),"p_environment":"Sandbox","p_transaction_id":"1234"})

    async def test_replay_acknowledged_without_grant(self):
        self.rpc.return_value = "already_recorded"
        result = await self.redeem()
        self.assertEqual(result["credits_granted"], 0)
        self.assertTrue(result["finish_transaction"])

    async def test_production_rejected_before_database(self):
        self.tx.environment = "Production"
        with self.assertRaises(InvalidPurchase):
            await self.redeem()
        self.rpc.assert_not_awaited()

    async def test_foreign_account_rejected_before_database(self):
        self.tx.appAccountToken = str(uuid4())
        with self.assertRaises(InvalidPurchase):
            await self.redeem()
        self.rpc.assert_not_awaited()

    async def test_forged_signature_rejected(self):
        self.verifier.verify_and_decode_transaction.side_effect = ValueError("bad")
        with self.assertRaises(InvalidPurchase):
            await self.redeem()
        self.rpc.assert_not_awaited()

    async def test_unexpected_database_response_does_not_acknowledge(self):
        for response in ("granted", True, None, {}, "unknown"):
            self.rpc.return_value = response
            with self.subTest(response=response), self.assertRaises(FulfillmentUnavailable):
                await self.redeem()

    async def test_database_failure_does_not_acknowledge(self):
        self.rpc.side_effect = RuntimeError("database unavailable")
        with self.assertRaises(RuntimeError):
            await self.redeem()
