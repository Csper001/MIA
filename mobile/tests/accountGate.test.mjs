import {test} from 'node:test';
import assert from 'node:assert/strict';
import {accountGate} from '../accountGate.mjs';
const s=id=>({user:{id}});
test('sign-out invalidates pending verification',async()=>{let resolve;const seen=[];const g=accountGate(x=>seen.push(x),()=>new Promise(r=>resolve=r));const pending=g.apply(s('a'));await g.apply(null);resolve();await pending;assert.equal(seen.at(-1),null);});
test('account switch clears previous account immediately',async()=>{let resolve;const seen=[];const g=accountGate(x=>seen.push(x),x=>x.user.id==='a'?Promise.resolve():new Promise(r=>resolve=r));await g.apply(s('a'));const pending=g.apply(s('b'));assert.equal(seen.at(-1),null);resolve();await pending;assert.equal(seen.at(-1),'b');});
test('closed gate ignores pending success',async()=>{let resolve;const seen=[];const g=accountGate(x=>seen.push(x),()=>new Promise(r=>resolve=r));const pending=g.apply(s('a'));g.close();resolve();await pending;assert.deepEqual(seen,[null]);});
