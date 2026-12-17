import test from "node:test";
import assert from "node:assert/strict";
import {planSceneDurations,createScenePlan,splitSceneScript,sceneTotal,nextSceneDuration,changeSceneDuration} from "./creativeScenePlan.js";
test("exact model durations",()=>{assert.deepEqual(planSceneDurations(25,[5,10]),[10,10,5]);assert.deepEqual(planSceneDurations(14,[4,6,8]),[8,6]);});
test("invalid and unachievable totals",()=>{assert.equal(planSceneDurations(7,[4,6]),null);assert.equal(planSceneDurations(181,[15]),null);assert.equal(planSceneDurations(5,[]),null);assert.equal(planSceneDurations(30,[2],12),null);});
test("does not exceed provider cap",()=>{assert.deepEqual(planSceneDurations(40,[10,30,40]),[30,10]);});

test("keeps every supplied paragraph in a mismatched script",()=>{const p=createScenePlan(20,[10],"Opening\n\nMiddle\n\nEnding");assert.equal(p.map(s=>s.prompt).join("\n\n"),"Opening\n\nMiddle\n\nEnding");});

test("preserves explicit blocks",()=>assert.deepEqual(splitSceneScript("Opening shot\n\nClosing shot",2),["Opening shot","Closing shot"]));
test("keeps every sentence if there are fewer blocks than scenes",()=>{const script="A rainy street. A traveler enters. A bus pulls away. The city wakes.";const parts=splitSceneScript(script,3);assert.equal(parts.length,3);assert.equal(parts.join(" "),script);});
test("preserves short scripts and punctuation",()=>{const script="Hello! ... What next?";assert.equal(splitSceneScript(script,2).join(" "),script);assert.deepEqual(splitSceneScript("Hello",3),["Hello","",""]);});
test("blank script",()=>assert.deepEqual(splitSceneScript("",2),["",""]));
test("planned durations total",()=>{const p=createScenePlan(30,[5,10,15],"First shot. Last shot.");assert.equal(p.reduce((sum,s)=>sum+s.seconds,0),30);assert.equal(p.map(s=>s.prompt).join(" "),"First shot. Last shot.");});

test("modular durations respect project cap",()=>{const scenes=[{id:"a",seconds:10,generationId:"old",prompt:"a"},{id:"b",seconds:5}];assert.equal(sceneTotal(scenes),15);assert.equal(nextSceneDuration(scenes,[5,10],20),5);assert.equal(nextSceneDuration(scenes,[5,10],15),10);const next=changeSceneDuration(scenes,"a",5,[5,10]);assert.equal(sceneTotal(next),10);assert.equal(next[0].generationId,null);assert.equal(changeSceneDuration(scenes,"a",7,[5,10]),scenes);assert.equal(nextSceneDuration([{seconds:180}],[5,10],180),null);});
