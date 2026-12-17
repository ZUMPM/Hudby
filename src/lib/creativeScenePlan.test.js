import test from "node:test";
import assert from "node:assert/strict";
import {planSceneDurations,createScenePlan} from "./creativeScenePlan.js";
test("exact model durations",()=>{assert.deepEqual(planSceneDurations(25,[5,10]),[10,10,5]);assert.deepEqual(planSceneDurations(14,[4,6,8]),[8,6]);});
test("invalid and unachievable totals",()=>{assert.equal(planSceneDurations(7,[4,6]),null);assert.equal(planSceneDurations(181,[15]),null);assert.equal(planSceneDurations(5,[]),null);assert.equal(planSceneDurations(30,[2],12),null);});
test("does not exceed provider cap",()=>{assert.deepEqual(planSceneDurations(40,[10,30,40]),[30,10]);});

test("keeps every supplied paragraph in a mismatched script",()=>{const p=createScenePlan(20,[10],"Opening\n\nMiddle\n\nEnding");assert.equal(p.map(s=>s.prompt).join("\n\n"),"Opening\n\nMiddle\n\nEnding");});
