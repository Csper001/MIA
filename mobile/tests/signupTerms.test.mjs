import test from 'node:test';
import assert from 'node:assert/strict';
import {signupTermsMetadata,SIGNUP_TERMS_VERSION} from '../signupTerms.mjs';

test('signup requires an affirmative terms choice',()=>{
 for(const value of [false,undefined,null,'true',1]) assert.throws(()=>signupTermsMetadata(value));
});
test('terms declaration includes only the policy version and acceptance timestamp',()=>{
 const date=new Date('2026-12-21T15:00:00Z');
 assert.deepEqual(signupTermsMetadata(true,date),{
  mia_terms_version:SIGNUP_TERMS_VERSION,mia_terms_accepted_at:date.toISOString()
 });
});
