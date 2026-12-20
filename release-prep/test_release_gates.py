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

    async def test_creative_scope_disabled_by_default(self):
        flags = {'MIA_PUBLIC_MOBILE_ENABLED':'true','MIA_DURABLE_LIMITS_ENABLED':'true','MIA_ACCOUNT_DELETION_ENABLED':'true','MIA_DELETION_MAX_DAYS':'7'}
        with patch.dict(os.environ, flags, clear=True), patch.object(mia, 'run_makeover', new_callable=AsyncMock) as generate:
            with self.assertRaises(HTTPException) as caught:
                await mia.mobile_customer_makeover(None, 'portrait', 'Not specified', 'Bearer fake', 'v2', 'personal')
            self.assertEqual(caught.exception.status_code, 503)
            generate.assert_not_awaited()

    async def test_creative_scope_requires_likeness_permission(self):
        flags = {'MIA_PUBLIC_MOBILE_ENABLED':'true','MIA_DURABLE_LIMITS_ENABLED':'true','MIA_ACCOUNT_DELETION_ENABLED':'true','MIA_DELETION_MAX_DAYS':'7','MIA_CREATIVE_PHOTOS_ENABLED':'true'}
        with patch.dict(os.environ, flags, clear=True), patch.object(mia, 'run_makeover', new_callable=AsyncMock) as generate:
            for consent in ('v1', None):
                with self.assertRaises(HTTPException) as caught:
                    await mia.mobile_customer_makeover(None, 'portrait', 'Not specified', 'Bearer fake', consent, 'personal')
                self.assertEqual(caught.exception.status_code, 400)
            generate.assert_not_awaited()

    async def test_creative_scope_routes_through_same_credit_flow(self):
        flags = {'MIA_PUBLIC_MOBILE_ENABLED':'true','MIA_DURABLE_LIMITS_ENABLED':'true','MIA_ACCOUNT_DELETION_ENABLED':'true','MIA_DELETION_MAX_DAYS':'7','MIA_CREATIVE_PHOTOS_ENABLED':'true'}
        with patch.dict(os.environ, flags, clear=True), patch.object(mia, 'run_makeover', new_callable=AsyncMock) as generate:
            for scope in ('personal', 'creative'):
                await mia.mobile_customer_makeover(None, 'portrait', 'Not specified', 'Bearer fake', 'v2', scope)
                generate.assert_awaited_with(None, 'portrait', 'Not specified', 'Bearer fake', mobile_test=False, precise_edit=True, scope=scope)

    async def test_invalid_scope_rejected(self):
        flags = {'MIA_PUBLIC_MOBILE_ENABLED':'true','MIA_DURABLE_LIMITS_ENABLED':'true','MIA_ACCOUNT_DELETION_ENABLED':'true','MIA_DELETION_MAX_DAYS':'7','MIA_CREATIVE_PHOTOS_ENABLED':'true'}
        with patch.dict(os.environ, flags, clear=True), patch.object(mia, 'run_makeover', new_callable=AsyncMock) as generate:
            with self.assertRaises(HTTPException) as caught:
                await mia.mobile_customer_makeover(None, 'portrait', 'Not specified', 'Bearer fake', 'v2', 'invalid')
            self.assertEqual(caught.exception.status_code, 400)
            generate.assert_not_awaited()

    def test_creative_prompts_contain_scope_and_likeness_safeguards(self):
        personal = mia.creative_edit_prompt('personal','navy suit')
        creative = mia.creative_edit_prompt('creative','fantasy scene')
        self.assertIn('full-body outfit', personal)
        self.assertIn('navy suit', personal)
        self.assertIn('fantasy scene', creative)
        for prompt in (personal, creative):
            self.assertIn('recognizable likeness', prompt)
            self.assertIn('non-consensual intimate images', prompt)
            self.assertNotIn('room/building geometry', prompt)

    def test_image_metrics_only_log_usage(self):
        from types import SimpleNamespace
        result = SimpleNamespace(usage=SimpleNamespace(input_tokens=10, output_tokens=20,
            input_tokens_details=SimpleNamespace(image_tokens=8, text_tokens=2)), data='PRIVATE IMAGE')
        with self.assertLogs('uvicorn.error', level='INFO') as captured:
            mia.log_image_usage(result, 'test-model', '1024x1024')
        self.assertIn('input_image_tokens=8', captured.output[0])
        self.assertNotIn('PRIVATE IMAGE', captured.output[0])

    async def test_beta_creative_default_off_and_no_public_gate_bypass(self):
        with patch.dict(os.environ, {}, clear=True), patch.object(mia, 'run_makeover', new_callable=AsyncMock) as generate:
            with self.assertRaises(HTTPException) as caught:
                await mia.mobile_test_makeover(None, 'portrait', 'Not specified', 'Bearer fake', 'v2', 'personal')
            self.assertEqual(caught.exception.status_code, 503)
            generate.assert_not_awaited()

    async def test_beta_creative_requires_permission_and_preserves_allowance_route(self):
        with patch.dict(os.environ, {'MIA_CREATIVE_BETA_ENABLED':'true','MIA_DURABLE_LIMITS_ENABLED':'true'}, clear=True), patch.object(mia, 'run_makeover', new_callable=AsyncMock) as generate:
            with self.assertRaises(HTTPException) as caught:
                await mia.mobile_test_makeover(None, 'portrait', 'Not specified', 'Bearer fake', 'v1', 'personal')
            self.assertEqual(caught.exception.status_code, 400)
            generate.assert_not_awaited()
            await mia.mobile_test_makeover(None, 'portrait', 'Not specified', 'Bearer fake', 'v2', 'personal')
            generate.assert_awaited_once_with(None, 'portrait', 'Not specified', 'Bearer fake', mobile_test=True, precise_edit=True, scope='personal')

    async def test_private_home_testflight_remains_unchanged(self):
        with patch.dict(os.environ, {}, clear=True), patch.object(mia, 'run_makeover', new_callable=AsyncMock) as generate:
            await mia.mobile_test_makeover(None, 'kitchen', 'Not specified', 'Bearer fake')
            generate.assert_awaited_once_with(None, 'kitchen', 'Not specified', 'Bearer fake', mobile_test=True)

    async def test_moderation_accepts_valid_text_only(self):
        from types import SimpleNamespace
        create = AsyncMock(return_value=SimpleNamespace(results=[SimpleNamespace(flagged=False)]))
        await mia.moderate_edit_instructions(SimpleNamespace(moderations=SimpleNamespace(create=create)), 'navy suit')
        create.assert_awaited_once_with(model='omni-moderation-latest', input='navy suit')

    async def test_moderation_blocks_flagged_and_fails_closed(self):
        from types import SimpleNamespace
        for response, code in [(SimpleNamespace(results=[SimpleNamespace(flagged=True)]),422),
                               (SimpleNamespace(results=[]),503),
                               (SimpleNamespace(results=[SimpleNamespace(flagged='false')]),503)]:
            create = AsyncMock(return_value=response)
            with self.assertRaises(HTTPException) as caught:
                await mia.moderate_edit_instructions(SimpleNamespace(moderations=SimpleNamespace(create=create)), 'synthetic test')
            self.assertEqual(caught.exception.status_code, code)
        create = AsyncMock(side_effect=RuntimeError('private upstream content'))
        with self.assertRaises(HTTPException) as caught:
            await mia.moderate_edit_instructions(SimpleNamespace(moderations=SimpleNamespace(create=create)), 'synthetic test')
        self.assertEqual(caught.exception.status_code, 503)
        self.assertNotIn('private upstream content', caught.exception.detail)

    async def test_beta_nonallowlisted_account_never_reaches_moderation_or_images(self):
        from io import BytesIO
        from PIL import Image
        buf = BytesIO()
        Image.new('RGB',(20,30)).save(buf,format='PNG')
        buf.seek(0)
        with patch.dict(os.environ, {}, clear=True), patch.object(mia,'verified_customer',new_callable=AsyncMock,return_value={'user_id':'synthetic'}), patch.object(mia,'credit_config',return_value=('https://example.invalid','test')), patch.object(mia,'normalized_image',new_callable=AsyncMock,return_value=buf), patch.object(mia,'reserve_generation',new_callable=AsyncMock), patch.object(mia,'release_generation',new_callable=AsyncMock), patch.object(mia,'credit_rpc',new_callable=AsyncMock,return_value=False) as rpc, patch.object(mia,'client') as provider:
            with self.assertRaises(HTTPException) as caught:
                await mia.run_makeover(None, 'portrait', 'Not specified', 'Bearer fake', mobile_test=True, precise_edit=True, scope='personal')
            self.assertEqual(caught.exception.status_code, 403)
            rpc.assert_awaited_once_with('mia_claim_mobile_test_slot', {'p_user_id':'synthetic'})
            provider.assert_not_called()

    async def test_public_flagged_request_refunds_reserved_credit_and_skips_image_api(self):
        from types import SimpleNamespace
        from io import BytesIO
        from PIL import Image
        buf = BytesIO()
        Image.new('RGB',(20,30)).save(buf,format='PNG'); buf.seek(0)
        provider = SimpleNamespace(moderations=SimpleNamespace(create=AsyncMock(return_value=SimpleNamespace(results=[SimpleNamespace(flagged=True)]))), images=SimpleNamespace(edit=AsyncMock()))
        with patch.dict(os.environ, {}, clear=True), patch.object(mia,'verified_customer',new_callable=AsyncMock,return_value={'user_id':'synthetic'}), patch.object(mia,'credit_config',return_value=('https://example.invalid','test')), patch.object(mia,'normalized_image',new_callable=AsyncMock,return_value=buf), patch.object(mia,'reserve_generation',new_callable=AsyncMock), patch.object(mia,'release_generation',new_callable=AsyncMock), patch.object(mia,'claim_durable_attempt',new_callable=AsyncMock), patch.object(mia,'credit_rpc',new_callable=AsyncMock,side_effect=['free',True]) as rpc, patch.object(mia,'client') as client:
            client.return_value.with_options.return_value=provider
            with self.assertRaises(HTTPException) as caught:
                await mia.run_makeover(None, 'synthetic test', 'Not specified', 'Bearer fake', mobile_test=False, precise_edit=True, scope='personal')
            self.assertEqual(caught.exception.status_code,422)
            provider.images.edit.assert_not_awaited()
            self.assertEqual(rpc.await_args_list[-1].args[0],'mia_finish_credit')
            self.assertFalse(rpc.await_args_list[-1].args[1]['p_success'])

    async def test_creative_beta_requires_durable_limit_flag(self):
        with patch.dict(os.environ, {'MIA_CREATIVE_BETA_ENABLED':'true'}, clear=True), patch.object(mia,'run_makeover',new_callable=AsyncMock) as generate:
            with self.assertRaises(HTTPException) as caught:
                await mia.mobile_test_makeover(None,'portrait','Not specified','Bearer fake','v2','personal')
            self.assertEqual(caught.exception.status_code,503)
            generate.assert_not_awaited()

    def test_safe_model_label_does_not_expose_arbitrary_config_values(self):
        self.assertEqual(mia.safe_image_model_label('gpt-image-2.6-flare'),'gpt-image-2.6-flare')
        self.assertEqual(mia.safe_image_model_label('gpt-image-1.5-2025-12-16'),'gpt-image-1.5-2025-12-16')
        self.assertEqual(mia.safe_image_model_label('secret-test-value'),'unrecognized')
        with patch.dict(os.environ,{},clear=True):
            self.assertEqual(mia.configured_image_model(),'gpt-image-2.6-flare')
        with patch.dict(os.environ,{'OPENAI_IMAGE_MODEL':'gpt-image-2.6-sunburst'},clear=True):
            self.assertEqual(mia.configured_image_model(),'gpt-image-2.6-sunburst')

if __name__ == '__main__':
    unittest.main()
