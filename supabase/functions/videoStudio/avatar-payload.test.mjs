import test from "node:test";
import assert from "node:assert/strict";
import {buildAvatarVideoPayload} from "./helpers.ts";
const portrait={type:"image_url",image_url:{url:"https://private.example/portrait?token=private"}};
const audio={type:"audio_url",audio_url:{url:"https://private.example/speech?token=private"}};
for(const tool of ["talking-photo","lip-sync","video-presenter"]){
 test(tool+" submits both HTTPS image and audio references, with no unrelated duration fields",()=>{
  const body=buildAvatarVideoPayload("heygen/avatar-iv","Move naturally.",portrait,audio);
  assert.deepEqual(body,{model:"heygen/avatar-iv",prompt:"Move naturally.",input_references:[portrait,audio]});
  assert(!("duration" in body));assert(!("generate_audio" in body));
 });
}
test("avatar payload fails before provider request if an audio or portrait reference is missing",()=>{
 assert.throws(()=>buildAvatarVideoPayload("heygen/avatar-iv","",portrait,null),/portrait and audio/);
 assert.throws(()=>buildAvatarVideoPayload("heygen/avatar-iv","",{type:"image_url",image_url:{url:"http://untrusted"}},audio),/verified HTTPS/);
});
