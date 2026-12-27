import asyncio
import unittest
from unittest.mock import AsyncMock, patch
from datetime import datetime, timezone
from types import SimpleNamespace
import httpx
from fastapi import FastAPI, HTTPException
from project_estimate import normalize_estimate, normalized_zip, estimate_router

UID = "11111111-1111-1111-1111-111111111111"
RID = "22222222-2222-2222-2222-222222222222"
RAW = {"eligible": True, "items": [{"label":"Walkway","low":2000,"high":4000},{"label":"Plants","low":1000,"high":2000}], "assumptions":"Assumes a typical small yard; quantities unverified."}

class EstimateTests(unittest.TestCase):
    def test_totals_and_zip(self):
        value = normalize_estimate(RAW, "06457")
        self.assertEqual((value["low"],value["high"]),(3000,6000))
        self.assertEqual(value["zip_code"], "06457")
        self.assertEqual(normalized_zip(""),"")
        with self.assertRaises(HTTPException):
            normalized_zip("bad")
    def test_non_home_and_invalid_output(self):
        self.assertFalse(normalize_estimate({"eligible":False},"")["eligible"])
        for low,high in [(400,100),(-1,100),(True,100),(100,10000001)]:
            with self.assertRaises(ValueError):
                normalize_estimate({**RAW,"items":[{"label":"Test","low":low,"high":high}]},"")

    def test_router_cache_and_ownership(self):
        async def exercise():
            row = {"request_id":RID,"scope":"home","design_brief":"Add landscaping and a walkway",
                   "project_estimate":None,"estimate_attempts":0,"estimate_claimed_at":None}
            ai = AsyncMock(return_value=SimpleNamespace(output_text=__import__("json").dumps(RAW)))
            reserve, durable, release = AsyncMock(), AsyncMock(), AsyncMock()
            async def verify(auth):
                if auth != "Bearer owner":
                    raise HTTPException(401)
                return {"user_id":UID}
            app=FastAPI()
            app.include_router(estimate_router(verified_customer=verify,
                credit_config=lambda:("https://db.test","secret"),
                pending_deletion=AsyncMock(return_value=None),deletion_processing_days=lambda:30,
                reserve_generation=reserve,claim_durable_attempt=durable,release_generation=release,
                client=lambda:SimpleNamespace(with_options=lambda **kw:SimpleNamespace(responses=SimpleNamespace(create=ai))),
                model=lambda:"test"))
            real_http=httpx.AsyncClient
            async def mock_db(request):
                import json
                query=request.url.params
                assert query["user_id"]=="eq."+UID
                if query["request_id"]!="eq."+RID:
                    return httpx.Response(200,json=[])
                if request.method=="PATCH":
                    expected=query.get("estimate_attempts")
                    if expected and expected!="eq."+str(row["estimate_attempts"]):
                        return httpx.Response(200,json=[])
                    if query.get("project_estimate")=="is.null" and row["project_estimate"] is not None:
                        return httpx.Response(200,json=[])
                    row.update(json.loads(request.content))
                return httpx.Response(200,json=[row.copy()])
            transport=httpx.MockTransport(mock_db)
            async with real_http(transport=httpx.ASGITransport(app=app),base_url="http://test") as api:
                with patch("project_estimate.httpx.AsyncClient",side_effect=lambda **kw:real_http(transport=transport,**kw)):
                    path=f"/api/makeovers/{RID}/estimate"
                    self.assertEqual((await api.get(path)).status_code,401)
                    hdr={"Authorization":"Bearer owner"}
                    self.assertEqual((await api.get("/api/makeovers/33333333-3333-3333-3333-333333333333/estimate",headers=hdr)).status_code,404)
                    self.assertIsNone((await api.get(path,headers=hdr)).json()["estimate"])
                    self.assertEqual((await api.post(path,headers=hdr,json={"zip_code":"bad"})).status_code,400)
                    first=await api.post(path,headers=hdr,json={"zip_code":"06457"})
                    self.assertEqual(first.status_code,200,first.text)
                    self.assertEqual(first.json()["estimate"]["low"],3000)
                    again=await api.post(path,headers=hdr,json={"zip_code":"90210"})
                    self.assertEqual(again.json(),first.json())
                    self.assertEqual((await api.get(path,headers=hdr)).json(),first.json())
                    ai.assert_awaited_once()
                    reserve.assert_awaited_once_with("advice")
                    durable.assert_awaited_once_with("advice")
                    release.assert_awaited_once_with("advice")
                    row.update(scope="personal",project_estimate=None)
                    self.assertFalse((await api.get(path,headers=hdr)).json()["available"])
                    self.assertEqual((await api.post(path,headers=hdr,json={})).status_code,422)
        asyncio.run(exercise())

if __name__=="__main__":
    unittest.main()
