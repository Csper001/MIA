"""Run from repository root: python -m unittest discover -s release-prep -p 'test_*.py'.
Mocked tests only: no calls to OpenAI, Supabase, or production.
"""
import os
import unittest
from unittest.mock import AsyncMock, patch
from fastapi import HTTPException
import app as mia


class ReleaseGateTests(unittest.IsolatedAsyncioTestCase):
    async def test_customer_endpoint_disabled_by_default(self):
        with patch.dict(os.environ, {}, clear=True), patch.object(mia, 'run_makeover', new_callable=AsyncMock) as generate:
            with self.assertRaises(HTTPException) as caught:
                await mia.mobile_customer_makeover(None, 'design', 'Not specified', 'Bearer fake', 'v1')
            self.assertEqual(caught.exception.status_code, 503)
            generate.assert_not_awaited()

    async def test_customer_endpoint_requires_durable_limits(self):
        with patch.dict(os.environ, {'MIA_PUBLIC_MOBILE_ENABLED':'true'}, clear=True):
            with self.assertRaises(HTTPException) as caught:
                await mia.mobile_customer_makeover(None, 'design', 'Not specified', 'Bearer fake', 'v1')
            self.assertEqual(caught.exception.status_code, 503)

    async def test_public_generation_requires_deletion_readiness(self):
        flags = {'MIA_PUBLIC_MOBILE_ENABLED':'true','MIA_DURABLE_LIMITS_ENABLED':'true'}
        with patch.dict(os.environ, flags, clear=True), patch.object(mia, 'run_makeover', new_callable=AsyncMock) as generate:
            with self.assertRaises(HTTPException) as caught:
                await mia.mobile_customer_makeover(None, 'design', 'Not specified', 'Bearer fake', 'v1')
            self.assertEqual(caught.exception.status_code, 503)
            generate.assert_not_awaited()

    async def test_pending_deletion_stops_generation_before_image_processing(self):
        flags = {'MIA_ACCOUNT_DELETION_ENABLED':'true','MIA_DELETION_MAX_DAYS':'7'}
        with patch.dict(os.environ, flags, clear=True), patch.object(mia, 'verified_customer', new_callable=AsyncMock, return_value={'user_id':'owner'}), patch.object(mia, 'pending_deletion', new_callable=AsyncMock, return_value='2026-12-14T00:00:00Z'), patch.object(mia, 'normalized_image', new_callable=AsyncMock) as normalize:
            with self.assertRaises(HTTPException) as caught:
                await mia.run_makeover(None, 'design', 'Not specified', 'Bearer fake', mobile_test=False)
            self.assertEqual(caught.exception.status_code, 403)
            normalize.assert_not_awaited()

    async def test_missing_consent_rejected_before_generation(self):
        flags = {'MIA_PUBLIC_MOBILE_ENABLED':'true','MIA_DURABLE_LIMITS_ENABLED':'true','MIA_ACCOUNT_DELETION_ENABLED':'true','MIA_DELETION_MAX_DAYS':'7'}
        with patch.dict(os.environ, flags, clear=True), patch.object(mia, 'run_makeover', new_callable=AsyncMock) as generate:
            with self.assertRaises(HTTPException) as caught:
                await mia.mobile_customer_makeover(None, 'design', 'Not specified', 'Bearer fake', None)
            self.assertEqual(caught.exception.status_code, 400)
            generate.assert_not_awaited()

    async def test_customer_endpoint_uses_credit_route_and_precise_prompt(self):
        flags = {'MIA_PUBLIC_MOBILE_ENABLED':'true','MIA_DURABLE_LIMITS_ENABLED':'true','MIA_ACCOUNT_DELETION_ENABLED':'true','MIA_DELETION_MAX_DAYS':'7'}
        with patch.dict(os.environ, flags, clear=True), patch.object(mia, 'run_makeover', new_callable=AsyncMock) as generate:
            await mia.mobile_customer_makeover(None, 'design', 'Not specified', 'Bearer fake', 'v1')
            generate.assert_awaited_once_with(None, 'design', 'Not specified', 'Bearer fake', mobile_test=False, precise_edit=True)

    async def test_durable_cap_rejection(self):
        flags = {'MIA_DURABLE_LIMITS_ENABLED':'true','MIA_MAKEOVER_DURABLE_DAILY_LIMIT':'5','MIA_MAKEOVER_DURABLE_MONTHLY_LIMIT':'50'}
        with patch.dict(os.environ, flags, clear=True), patch.object(mia, 'credit_rpc', new_callable=AsyncMock, return_value=False) as rpc:
            with self.assertRaises(HTTPException) as caught:
                await mia.claim_durable_attempt('makeover')
            self.assertEqual(caught.exception.status_code, 429)
            rpc.assert_awaited_once_with('mia_claim_durable_attempt', {'p_kind':'makeover','p_daily_limit':5,'p_monthly_limit':50})

    async def test_deletion_disabled_by_default(self):
        with patch.dict(os.environ, {}, clear=True), patch.object(mia, 'credit_rpc', new_callable=AsyncMock) as rpc:
            with self.assertRaises(HTTPException) as caught:
                await mia.request_account_deletion('Bearer fake', 'delete-account')
            self.assertEqual(caught.exception.status_code, 503)
            rpc.assert_not_awaited()

    async def test_deletion_requires_confirmation(self):
        flags={'MIA_ACCOUNT_DELETION_ENABLED':'true','MIA_DELETION_MAX_DAYS':'7'}
        with patch.dict(os.environ, flags, clear=True), patch.object(mia,'verified_customer',new_callable=AsyncMock,return_value={'user_id':'owner'}), patch.object(mia,'credit_rpc',new_callable=AsyncMock) as rpc:
            with self.assertRaises(HTTPException) as caught:
                await mia.request_account_deletion('Bearer fake', None)
            self.assertEqual(caught.exception.status_code, 400)
            rpc.assert_not_awaited()

    async def test_deletion_identity_comes_from_verified_session(self):
        flags={'MIA_ACCOUNT_DELETION_ENABLED':'true','MIA_DELETION_MAX_DAYS':'7'}
        with patch.dict(os.environ, flags, clear=True), patch.object(mia,'verified_customer',new_callable=AsyncMock,return_value={'user_id':'owner'}), patch.object(mia,'credit_rpc',new_callable=AsyncMock,return_value='2026-12-14T00:00:00Z') as rpc:
            result=await mia.request_account_deletion('Bearer fake','delete-account')
            rpc.assert_awaited_once_with('mia_request_account_deletion',{'p_user_id':'owner'})
            self.assertEqual(result['processing_days'],7)

if __name__ == '__main__':
    unittest.main()
