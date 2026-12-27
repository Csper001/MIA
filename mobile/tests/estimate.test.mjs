import test from 'node:test';
import assert from 'node:assert/strict';
import {estimatePath,validEstimateZip,fetchEstimate} from '../estimateApi.mjs';
const id='12345678-1234-1234-1234-123456789abc';
test('validates optional ZIP and exact makeover UUID',()=>{
 assert.equal(validEstimateZip(''),true);assert.equal(validEstimateZip('06457'),true);
 assert.equal(validEstimateZip('0645'),false);assert.throws(()=>estimatePath('../credits'));
});
test('read and free creation use only the estimate route, with auth',async()=>{
 const sent=[];const send=async(url,opts)=>{sent.push({url,opts});return {ok:true,json:async()=>({available:true,estimate:null})}};
 await fetchEstimate('https://example.test',id,'token',undefined,send);
 await fetchEstimate('https://example.test',id,'token','06457',send);
 assert.equal(sent[0].opts.method,'GET');assert.equal(sent[1].opts.method,'POST');
 assert.equal(sent[1].url,'https://example.test/api/makeovers/'+id+'/estimate');
 assert.deepEqual(JSON.parse(sent[1].opts.body),{zip_code:'06457'});
 assert.equal(sent[1].opts.headers.Authorization,'Bearer token');
});
test('invalid ZIP and missing authentication are rejected before sending',async()=>{
 let called=false;const send=async()=>{called=true};
 await assert.rejects(fetchEstimate('https://example.test',id,'token','bad',send));
 await assert.rejects(fetchEstimate('https://example.test',id,'','',send));
 assert.equal(called,false);
});
