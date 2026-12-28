import asyncio
import io
import os
import unittest
from types import SimpleNamespace
from unittest.mock import AsyncMock, Mock, patch
from PIL import Image
from fastapi import HTTPException
import app
from auto_scope import classify_scope, thumbnail_data, universal_edit_prompt

class AutoScopeTests(unittest.IsolatedAsyncioTestCase):
    async def test_all_public_modes_route_to_one_pipeline(self):
        with patch.dict(os.environ, {"MIA_PUBLIC_MOBILE_ENABLED":"true","MIA_CREATIVE_PHOTOS_ENABLED":"true"}), patch.object(app,"durable_limits_enabled",return_value=True), patch.object(app,"deletion_processing_days",return_value=30), patch.object(app,"run_makeover",new_callable=AsyncMock) as run:
            for label, consent in [("home","v1"),("personal","v2"),("creative","v2"),("auto","v2")]:
                await app.mobile_customer_makeover(None,"Edit photo","Not specified","token",consent,label)
                self.assertEqual(run.call_args.kwargs,{"mobile_test":False,"precise_edit":True,"scope":"auto"})
            with self.assertRaises(HTTPException):
                await app.mobile_customer_makeover(None,"Edit photo","Not specified","token","v1","auto")
            self.assertEqual(run.await_count,4)

    async def test_classification_uses_photo_and_brief_returns_only_allowed_scope(self):
        client=Mock()
        create=AsyncMock()
        client.with_options.return_value.responses.create=create
        for output, expected in [("home","home"),("personal","personal"),("creative","creative"),("invalid","creative")]:
            create.return_value=SimpleNamespace(output_text=output)
            self.assertEqual(await classify_scope(client,"data:image/jpeg;base64,abc","Make my hair auburn"),expected)
            args=create.call_args.kwargs
            self.assertEqual(args["input"][0]["content"][0]["text"],"Make my hair auburn")
            self.assertEqual(args["input"][0]["content"][1]["type"],"input_image")
            self.assertFalse(args["store"])
        create.side_effect=RuntimeError("provider unavailable")
        self.assertEqual(await classify_scope(client,"data:image/jpeg;base64,abc","Remodel bathroom"),"creative")

    def test_thumbnail_preserves_image_stream_and_prompt_supports_all_subjects(self):
        buf=io.BytesIO();Image.new("RGB",(900,600)).save(buf,"PNG");buf.seek(0)
        self.assertTrue(thumbnail_data(buf).startswith("data:image/jpeg;base64,"))
        self.assertEqual(buf.tell(),0)
        for word in ("home interiors","personal styling","fantasy","auburn"):
            self.assertIn(word,universal_edit_prompt("Give me auburn hair","Not specified"))

if __name__=="__main__":unittest.main()
