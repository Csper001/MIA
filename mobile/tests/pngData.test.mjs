import {test} from 'node:test';
import assert from 'node:assert/strict';
import {pngBytesAsset,pngDataAsset,MAX_PNG_BYTES} from '../pngData.mjs';
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jP1sAAAAASUVORK5CYII=','base64');
test('encodes a PNG without altering bytes',()=>{const asset=pngBytesAsset(new Uint8Array(png));assert.equal(asset.uri,'data:image/png;base64,'+png.toString('base64'));assert.equal(asset.fileSize,png.length);assert.equal(asset.mimeType,'image/png');assert.deepEqual(pngDataAsset(asset.uri),asset);});
test('rejects invalid MIME, malformed base64 and oversized PNG',()=>{for(const bad of ['https://example.com/a.png','data:image/jpeg;base64,'+png.toString('base64'),'data:image/png;base64,abcd','data:image/png;base64,iVBORw0KGgo!'])assert.throws(()=>pngDataAsset(bad));assert.throws(()=>pngBytesAsset(new Uint8Array([1,2,3])));const tooBig=new Uint8Array(MAX_PNG_BYTES+1);tooBig.set(png);assert.throws(()=>pngBytesAsset(tooBig));});
test('handles base64 chunk boundaries and padding',()=>{for(const n of [8,9,10,12287,12288,12289,20000]){const bytes=new Uint8Array(n);bytes.set(png.subarray(0,8));for(let i=8;i<n;i++)bytes[i]=i%256;assert.equal(pngBytesAsset(bytes).uri,'data:image/png;base64,'+Buffer.from(bytes).toString('base64'));}});
