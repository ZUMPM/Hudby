import test from "node:test";
import assert from "node:assert/strict";
import {assertImportableMedia} from "./editorMediaImport.js";
const make=(type,size=4)=>({name:"generated",blob:new Blob([new Uint8Array(size)],{type})});
test("accepts only supported image and video files",()=>{
 assert.equal(assertImportableMedia(make("image/png"),"image"),"image/png");
 assert.equal(assertImportableMedia(make("image/webp"),"image"),"image/webp");
 assert.equal(assertImportableMedia(make("video/mp4"),"video"),"video/mp4");
 assert.equal(assertImportableMedia(make("video/webm"),"video"),"video/webm");
});
test("rejects unsupported media, missing assets, svg and oversized input",()=>{
 assert.throws(()=>assertImportableMedia(null,"image"),/Choose media/);
 assert.throws(()=>assertImportableMedia(make("image/svg+xml"),"image"),/PNG, JPEG/);
 assert.throws(()=>assertImportableMedia(make("audio/wav"),"video"),/MP4 or WebM/);
 assert.throws(()=>assertImportableMedia(make("video/mp4",100*1024*1024+1),"video"),/100 MB/);
});
