import test from "node:test";
import assert from "node:assert/strict";
import {VIDEO_STUDIO_TOOL_MAP,getVideoStudioModelPool} from "./videoStudioTools.js";

const verified={
 id:"heygen/avatar-iv",name:"Avatar IV",input_modalities:["text","image","audio"],
 hudby_provider_slug:"heygen",hudby_supports_audio_reference:true,
 supports_references:true,hudby_input_image_cost_cents:0,hudby_per_second_price_cents:5,
 hudby_capabilities:["talking_photo","lip_sync","video_presenter"],
 hudby_required_input_modalities:["image","audio"]
};
for(const toolId of ["talking-photo","lip-sync","video-presenter"]){
 test(toolId+" selects the verified photo + audio provider without introducing an unsafe fallback",()=>{
   const tool=VIDEO_STUDIO_TOOL_MAP[toolId];
   assert.deepEqual(getVideoStudioModelPool(tool,{avatar:[verified]}).map(m=>m.id),["heygen/avatar-iv"]);
   const legacy={...verified,hudby_supports_audio_reference:undefined};
   assert.equal(getVideoStudioModelPool(tool,{avatar:[legacy]}).length,0);
   assert.equal(getVideoStudioModelPool(tool,{avatar:[{...verified,supports_references:false}]}).length,0);
 });
}
