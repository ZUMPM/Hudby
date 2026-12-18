import test from "node:test";
import assert from "node:assert/strict";
import {storyboardEditorProject} from "./sceneMovie.js";
const scenes=[
 {sceneId:"one",generationId:"job-1",prompt:"Opening shot",start:0,end:2},
 {sceneId:"two",generationId:"job-2",prompt:"Middle shot",start:2,end:4.2},
 {sceneId:"three",generationId:"job-3",prompt:"Closing shot",start:4.2,end:7.5},
];
test("joined storyboard is one editable source with actual labeled scene ranges",()=>{
 const media={blob:new Blob(["video"],{type:"video/webm"}),scenes};
 const project=storyboardEditorProject(media,"Complete movie",1);
 assert.equal(project.kind,"video");
 assert.equal(project.settings.segments.length,3);
 assert.deepEqual(project.settings.segments.map(s=>s.label),["Scene 1","Scene 2","Scene 3"]);
 assert.equal(project.initialClipIndex,1);
 assert.equal(project.settings.segments[1].prompt,"Middle shot");
 assert.equal(project.source.blob,media.blob);
});
test("invalid or incomplete assembly boundaries fail rather than silently losing scenes",()=>{
 const media={blob:new Blob(["video"],{type:"video/mp4"}),scenes:[scenes[0],{...scenes[1],start:2.7}]};
 assert.throws(()=>storyboardEditorProject(media),/not continuous/);
 assert.throws(()=>storyboardEditorProject({scenes}),/Assemble/);
});
