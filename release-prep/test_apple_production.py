import os
import unittest
from types import SimpleNamespace
from unittest.mock import AsyncMock, Mock, patch
from uuid import uuid4
from fastapi import FastAPI, HTTPException
from fastapi.testclient import TestClient
from apple_production import (apple_root_certificates, production_configured,
    production_apple_router, PRODUCTION_SUPABASE_URL)
from apple_purchase import PRODUCT_ID, BUNDLE_ID

class ProductionFulfillmentTests(unittest.TestCase):
    def setUp(self):
        self.account = str(uuid4())
        self.customer = AsyncMock(return_value={"user_id": self.account})
        self.grant_status = "production_granted"
        self.mode = "customer"
        async def rpc(name, payload):
            return self.mode if name == "mia_apple_account_mode" else self.grant_status
        self.rpc = AsyncMock(side_effect=rpc)
        self.deletion = AsyncMock(return_value=None)
        app = FastAPI()
        app.include_router(production_apple_router(verified_customer=self.customer,
            credit_rpc=self.rpc, pending_deletion=self.deletion))
        self.client = TestClient(app)
        self.headers = {"Authorization": "Bearer fixture"}
        self.verifier = Mock(spec=["verify_and_decode_transaction"])
        self.tx = dict(bundleId=BUNDLE_ID, productId=PRODUCT_ID, environment="Production",
            type="Consumable", inAppOwnershipType="PURCHASED", quantity=1,
            revocationDate=None, appAccountToken=self.account, transactionId="123456789")
        self.verifier.verify_and_decode_transaction.return_value = SimpleNamespace(**self.tx)

    def post(self, **kwargs):
        return self.client.post("/api/apple/production/redeem", headers=self.headers,
            **(kwargs or {"json":{"signed_transaction":"fixture"}}))

    def test_configuration_fail_closed(self):
        with patch.dict(os.environ, {}, clear=True):
            self.assertFalse(production_configured())
            self.assertEqual(self.post().status_code, 503)
        config = {"MIA_ENABLE_APPLE_PRODUCTION_REDEMPTION":"true",
            "MIA_DEPLOYMENT_ENV":"production", "SUPABASE_URL":PRODUCTION_SUPABASE_URL,
            "SUPABASE_SECRET_KEY":"fixture", "SUPABASE_PUBLISHABLE_KEY":"fixture"}
        with patch.dict(os.environ, config, clear=True):
            self.assertTrue(production_configured())
            os.environ["MIA_ENABLE_APPLE_SANDBOX_REDEMPTION"]="true"
            self.assertFalse(production_configured())
            os.environ.pop("MIA_ENABLE_APPLE_SANDBOX_REDEMPTION")
            os.environ["SUPABASE_URL"]="https://sandbox.invalid"
            self.assertFalse(production_configured())
        self.assertFalse(any(c.args[0].startswith("mia_grant") for c in self.rpc.await_args_list))

    def test_confirm_and_retry(self):
        with patch("apple_production.production_configured", return_value=True), \
             patch("apple_production.production_verifier", return_value=self.verifier):
            first = self.post()
            self.grant_status="already_recorded"
            again = self.post()
        self.assertEqual(first.json(), {"environment":"Production","status":"production_granted",
            "credits_granted":3,"finish_transaction":True})
        self.assertEqual(again.json(), {"environment":"Production","status":"already_recorded",
            "credits_granted":0,"finish_transaction":True})
        self.rpc.assert_awaited_with("mia_grant_apple_production_credits",{
            "p_user_id":self.account,"p_environment":"Production","p_transaction_id":"123456789"})

    def test_reject_sandbox_wrong_owner_and_signature(self):
        with patch("apple_production.production_configured", return_value=True), \
             patch("apple_production.production_verifier", return_value=self.verifier):
            for invalid in [{"environment":"Sandbox"},{"appAccountToken":str(uuid4())}]:
                self.verifier.verify_and_decode_transaction.return_value=SimpleNamespace(**(self.tx|invalid))
                self.assertEqual(self.post().status_code,400)
            self.verifier.verify_and_decode_transaction.side_effect=ValueError("bad signature")
            self.assertEqual(self.post().status_code,400)
        self.assertFalse(any(c.args[0].startswith("mia_grant") for c in self.rpc.await_args_list))

    def test_malformed_and_large_body(self):
        with patch("apple_production.production_configured",return_value=True):
            self.assertEqual(self.post(json={"signed_transaction":"fixture","user_id":self.account}).status_code,400)
            self.assertEqual(self.post(content=b"x"*40001).status_code,413)
        self.assertFalse(any(c.args[0].startswith("mia_grant") for c in self.rpc.await_args_list))

    def test_database_failure_not_acknowledged(self):
        with patch("apple_production.production_configured",return_value=True), \
             patch("apple_production.production_verifier",return_value=self.verifier):
            self.grant_status="sandbox_granted"
            self.assertEqual(self.post().status_code,503)
            self.rpc.side_effect=HTTPException(503,"database unavailable")
            self.assertEqual(self.post().status_code,503)

    def test_deletion_disables_status(self):
        self.deletion.return_value="pending"
        with patch("apple_production.production_configured",return_value=True):
            r=self.client.get("/api/apple/production/status",headers=self.headers)
        self.assertEqual(r.json(),{"production_enabled":False,"review_enabled":False})

    def test_review_and_customer_are_exclusive(self):
        config = {"MIA_ENABLE_APPLE_PRODUCTION_REDEMPTION":"true",
            "MIA_ENABLE_APPLE_REVIEW_REDEMPTION":"true",
            "MIA_DEPLOYMENT_ENV":"production","SUPABASE_URL":PRODUCTION_SUPABASE_URL,
            "SUPABASE_SECRET_KEY":"fixture","SUPABASE_PUBLISHABLE_KEY":"fixture"}
        with patch.dict(os.environ,config,clear=True), \
             patch("apple_production.production_verifier",return_value=self.verifier), \
             patch("apple_production.review_verifier",return_value=self.verifier):
            status = lambda: self.client.get("/api/apple/production/status",headers=self.headers).json()
            review = lambda: self.client.post("/api/apple/review/redeem",headers=self.headers,json={"signed_transaction":"fixture"})
            self.assertEqual(status(),{"production_enabled":True,"review_enabled":False,"purchase_environment":"Production"})
            self.assertEqual(review().status_code,403)
            self.mode="review"
            self.assertEqual(status(),{"production_enabled":False,"review_enabled":True,"purchase_environment":"Sandbox"})
            self.assertEqual(self.post().status_code,403)
            self.assertEqual(review().status_code,400)
            self.verifier.verify_and_decode_transaction.return_value=SimpleNamespace(**(self.tx|{"environment":"Sandbox"}))
            self.grant_status="review_granted"
            self.assertEqual(review().json(),{"environment":"Sandbox","status":"review_granted","credits_granted":3,"finish_transaction":True})
            self.rpc.assert_awaited_with("mia_grant_apple_review_credits",{"p_user_id":self.account,"p_environment":"Sandbox","p_transaction_id":"123456789"})
            self.grant_status="already_recorded"
            self.assertEqual(review().json()["credits_granted"],0)
            self.mode="review_disabled"
            self.assertEqual(status(),{"production_enabled":False,"review_enabled":False})
            self.assertEqual(review().status_code,403)

    def test_root_pinned(self):
        self.assertEqual(len(apple_root_certificates()),1)

if __name__=="__main__":
    unittest.main()

