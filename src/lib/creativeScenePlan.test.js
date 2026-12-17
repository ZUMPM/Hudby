import test from "node:test";
import assert from "node:assert/strict";
import {createScenePlan,planStoryDurations,reconcileScenePlan,changeSceneDuration} from "./creativeScenePlan.js";
test("each paragraph gets its own supported scene",()=>{const script="A dog arrives.\n\nThe office is a mess.\n\nThe dog goes home.";assert.deepEqual(planStoryDurations(60,[10,20,30],script),[20,20,20]);assert.deepEqual(createScenePlan(60,[10,20,30],script).map(s=>s.prompt),script.split("\n\n"));});
test("incompatible story durations are rejected",()=>{assert.equal(planStoryDurations(20,[4,6,8],"First.\n\nSecond."),null);});
test("unchanged clips survive storyboard edits and reordering",()=>{const previous=[{id:"a",seconds:5,prompt:"Opening",generationId:"clip-a"},{id:"b",seconds:5,prompt:"Ending",generationId:"clip-b"}];const next=[{id:"new-b",seconds:5,prompt:"Ending",generationId:null},{id:"new-a",seconds:5,prompt:"Opening changed",generationId:null}];assert.deepEqual(reconcileScenePlan(previous,next),[previous[1],next[1]]);});
test("changing duration invalidates only the changed clip",()=>{const previous=[{id:"a",seconds:5,prompt:"A",generationId:"clip-a"},{id:"b",seconds:5,prompt:"B",generationId:"clip-b"}];assert.deepEqual(changeSceneDuration(previous,"a",10,[5,10]),[{...previous[0],seconds:10,generationId:null},previous[1]]);});
