import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
test('app config points to an opaque 1024x1024 PNG icon',()=>{
 const {expo}=JSON.parse(readFileSync(new URL('../app.json',import.meta.url),'utf8'));
 const png=readFileSync(new URL('../'+expo.icon,import.meta.url));
 assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
 assert.equal(png.subarray(12,16).toString(),'IHDR');
 assert.equal(png.readUInt32BE(16),1024);
 assert.equal(png.readUInt32BE(20),1024);
 assert.equal(png[25],2); // Truecolor RGB without an alpha channel
});
