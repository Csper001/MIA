import unittest
from types import SimpleNamespace
from unittest.mock import Mock
from uuid import uuid4
from apple_purchase import verify_purchase, InvalidPurchase, BUNDLE_ID, PRODUCT_ID

class PurchaseTests(unittest.TestCase):
    def setUp(self):
        self.account = uuid4()
        self.tx = dict(bundleId=BUNDLE_ID, productId=PRODUCT_ID, environment="Production",
            type="Consumable", inAppOwnershipType="PURCHASED", quantity=1,
            revocationDate=None, appAccountToken=str(self.account), transactionId="123456789")
    def check(self, **changes):
        verifier = Mock()
        verifier.verify_and_decode_signed_transaction.return_value = SimpleNamespace(**(self.tx|changes))
        return verify_purchase("signed-fixture", verifier=verifier, account_id=self.account, environment="Production")
    def test_valid(self):
        self.assertEqual(self.check().credits,3)
    def test_reject_mismatches(self):
        for changes in [
            {"bundleId":"other"}, {"productId":"other"}, {"environment":"Sandbox"},
            {"type":"Non-Consumable"}, {"inAppOwnershipType":"FAMILY_SHARED"},
            {"quantity":2}, {"quantity":True}, {"revocationDate":1},
            {"appAccountToken":str(uuid4())}, {"appAccountToken":None},
            {"transactionId":""}, {"transactionId":"not-a-transaction"},
        ]:
            with self.subTest(changes=changes), self.assertRaises(InvalidPurchase):
                self.check(**changes)
    def test_signature_failure(self):
        verifier = Mock()
        verifier.verify_and_decode_signed_transaction.side_effect = RuntimeError("private upstream data")
        with self.assertRaisesRegex(InvalidPurchase,"Unable to verify transaction"):
            verify_purchase("bad",verifier=verifier,account_id=self.account,environment="Production")
    def test_invalid_input(self):
        verifier = Mock()
        for raw in ("",None,"x"*32769):
            with self.assertRaises(InvalidPurchase):
                verify_purchase(raw,verifier=verifier,account_id=self.account,environment="Production")
        verifier.verify_and_decode_signed_transaction.assert_not_called()

if __name__ == "__main__":
    unittest.main()
