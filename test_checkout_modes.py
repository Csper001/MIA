"""Offline checkout tests. Run python test_checkout_modes.py from the repo root."""
import asyncio, ast, os, unittest
from pathlib import Path
from unittest.mock import AsyncMock, MagicMock, patch

class HTTPException(Exception):
    pass

class CheckoutTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        source = Path("app.py").read_text()
        tree = ast.parse(source[source.index("STRIPE_SANDBOX_PRICE_ID ="):source.index("# Validate customer tokens")])
        for node in tree.body:
            if isinstance(node, ast.AsyncFunctionDef):
                node.decorator_list = []
        self.stripe = MagicMock()
        self.grant = AsyncMock(return_value=True)
        self.ns = dict(os=os, asyncio=asyncio, stripe=self.stripe, Header=MagicMock(),
                       Request=object, HTTPException=HTTPException, credit_rpc=self.grant,
                       durable_limits_enabled=lambda: True, deletion_processing_days=lambda: 7,
                       pending_deletion=AsyncMock(return_value=False), verified_customer=AsyncMock(return_value=dict(user_id="u", email="a@example.org")))
        exec(compile(tree, "app.py", "exec"), self.ns)
        self.enterContext(patch.dict(os.environ, dict(STRIPE_SECRET_KEY="sk_live_dummy",
            STRIPE_WEBHOOK_SECRET="whsec_dummy", MIA_STRIPE_LIVE_PRICE_ID="price_dummy",
            SUPABASE_SECRET_KEY="dummy", MIA_PUBLIC_BETA="false", MIA_CHECKOUT_TAX_MODE="automatic",
            MIA_PUBLIC_URL="https://miahomeai.com"), clear=True))
        self.session = dict(id="cs_live_dummy", livemode=True, client_reference_id="u",
            amount_subtotal=500, amount_total=500, currency="usd", payment_status="paid", mode="payment",
            metadata=dict(pack="three_makeovers", environment="live", user_id="u"))
        self.stripe.Webhook.construct_event.return_value = dict(type="checkout.session.completed",
            id="evt_dummy", livemode=True, data=dict(object=self.session))
        self.stripe.checkout.Session.list_line_items.return_value = dict(
            data=[dict(quantity=1, price=dict(id="price_dummy"))], has_more=False)
        self.request = MagicMock()
        self.request.body = AsyncMock(return_value=b"mock")

    async def test_disabled(self):
        with self.assertRaises(HTTPException):
            await self.ns["create_checkout"](x_mia_checkout_mode="live")
        self.stripe.checkout.Session.create.assert_not_called()

    async def test_stale_test_page_and_pending_deletion(self):
        os.environ["MIA_ENABLE_LIVE_CHECKOUT"] = "true"
        with self.assertRaises(HTTPException):
            await self.ns["create_checkout"](x_mia_checkout_mode="sandbox")
        self.ns["pending_deletion"].return_value = True
        with self.assertRaises(HTTPException):
            await self.ns["create_checkout"](x_mia_checkout_mode="live")
        self.stripe.checkout.Session.create.assert_not_called()

    async def test_price(self):
        os.environ["MIA_ENABLE_LIVE_CHECKOUT"] = "true"
        price = self.stripe.Price.retrieve.return_value
        price.tax_behavior = "exclusive"
        price.active = price.livemode = True
        price.type, price.currency, price.unit_amount = "one_time", "usd", 600
        with self.assertRaises(HTTPException):
            await self.ns["create_checkout"](x_mia_checkout_mode="live")
        self.stripe.checkout.Session.create.assert_not_called()
        price.unit_amount = 500
        await self.ns["create_checkout"](x_mia_checkout_mode="live")
        self.stripe.checkout.Session.create.assert_called_once()

    async def test_paused_fulfillment(self):
        await self.ns["stripe_webhook"](self.request)
        self.grant.assert_awaited_once_with("mia_grant_purchase", dict(
            p_user_id="u", p_session_id="cs_live_dummy", p_event_id="evt_dummy"))

    async def test_tax(self):
        os.environ["MIA_ENABLE_LIVE_CHECKOUT"] = "true"
        del os.environ["MIA_CHECKOUT_TAX_MODE"]
        self.assertFalse(self.ns["live_ready"]())
        self.session.update(total_details={"amount_tax":32}, amount_total=532)
        await self.ns["stripe_webhook"](self.request)
        self.grant.assert_awaited_once()
        self.session["amount_total"] = 533
        with self.assertRaises(HTTPException):
            await self.ns["stripe_webhook"](self.request)
        self.grant.assert_awaited_once()

    async def test_invalid(self):
        for k,v in [("livemode",False), ("currency","eur"), ("amount_total",1), ("client_reference_id","other")]:
            with patch.dict(self.session, {k:v}), self.assertRaises(HTTPException):
                await self.ns["stripe_webhook"](self.request)
        self.session["payment_status"]="unpaid"
        await self.ns["stripe_webhook"](self.request)
        self.grant.assert_not_awaited()

    async def test_sandbox(self):
        os.environ.update(STRIPE_SECRET_KEY="sk_test_dummy", MIA_ENABLE_SANDBOX_CHECKOUT="true")
        self.assertEqual(await self.ns["checkout_status"](), dict(sandbox_enabled=True, live_enabled=False))

if __name__ == "__main__":
    unittest.main()
