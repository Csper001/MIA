import os, unittest
from unittest.mock import AsyncMock, patch
import httpx
import app as mia
from apple_purchase import build_verifier

class SandboxGuardTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.flags={'MIA_ENABLE_APPLE_SANDBOX_REDEMPTION':'true','MIA_DEPLOYMENT_ENV':'sandbox',
                    'SUPABASE_URL':mia.APPLE_TEST_SUPABASE_URL,'SUPABASE_SECRET_KEY':'test-secret',
                    'SUPABASE_PUBLISHABLE_KEY':'test-public'}
    async def test_production_database_rejected_before_auth(self):
        with patch.dict(os.environ,{**self.flags,'SUPABASE_URL':'https://tmyuhplzbjxpwkatxrpp.supabase.co'},clear=True):
            async with httpx.AsyncClient(transport=httpx.ASGITransport(app=mia.app),base_url='http://test') as c:
                self.assertEqual((await c.post('/api/apple/sandbox/redeem',json={})).status_code,503)
                self.assertEqual((await c.get('/api/me')).status_code,503)
    async def test_only_test_routes_allowed(self):
        with patch.dict(os.environ,self.flags,clear=True):
            async with httpx.AsyncClient(transport=httpx.ASGITransport(app=mia.app),base_url='http://test') as c:
                for path in ('/api/makeover','/api/advice','/api/checkout','/api/stripe/webhook'):
                    self.assertEqual((await c.post(path)).status_code,404)
                self.assertEqual((await c.post('/api/apple/sandbox/redeem',json={})).status_code,401)
                self.assertEqual((await c.get('/api/apple/sandbox/status')).status_code,401)
    def test_pinned_root_builds_real_apple_verifier(self):
        self.assertIsNotNone(build_verifier(root_certificates=mia.apple_root_certificates(),environment='Sandbox'))

if __name__=='__main__':
    unittest.main()
