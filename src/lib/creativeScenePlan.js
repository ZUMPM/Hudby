// Plan only: every clip is submitted independently through the existing priced generator.
export function planSceneDurations(total, supported, maxScenes=12){
 const target=Number(total), options=[...new Set(supported.map(Number).filter(n=>Number.isInteger(n)&&n>0&&n<=30))].sort((a,b)=>b-a);
 if(!Number.isInteger(target)||target<1||target>180||!options.length)return null;
 const best=Array(target+1).fill(null);best[0]=[];
 for(let t=1;t<=target;t++){for(const d of options){if(t>=d&&best[t-d]&&best[t-d].length<maxScenes){const candidate=[...best[t-d],d];if(!best[t]||candidate.length<best[t].length)best[t]=candidate;}}}
 return best[target]?.sort((a,b)=>b-a)||null;
}
// Prefer explicit scene blocks, then sentence boundaries, then words.
// Never drop a script merely because the number of blocks differs from clips.
export function splitSceneScript(script,count){
 const original=String(script||"").trim();
 if(!Number.isInteger(count)||count<1)return [];
 if(!original)return Array(count).fill("");
 const blocks=original.split(/\n\s*\n|\n(?=\s*(?:scene|shot)\s+\d+[:.\-])/i).map(p=>p.trim()).filter(Boolean);
 if(blocks.length===count)return blocks;
 let units=blocks,separator="\n\n";
 if(units.length<count){units=blocks.flatMap(b=>b.split(/(?<=[.!?])\s+/).map(s=>s.trim()).filter(Boolean));separator=" ";}
 if(units.length<count){units=original.split(/\s+/);separator=" ";}
 if(units.length<count)return [...units,...Array(count-units.length).fill("")];
 const result=[];let cursor=0;
 for(let i=0;i<count;i++){const take=Math.ceil((units.length-cursor)/(count-i));result.push(units.slice(cursor,cursor+take).join(separator));cursor+=take;}
 return result;
}
export function createScenePlan(total,supported,script){
 const durations=planStoryDurations(total,supported,script);
 if(!durations)return null;
 const parts=splitSceneScript(script,durations.length);
 return durations.map((seconds,i)=>({id:crypto.randomUUID(),seconds,prompt:parts[i],generationId:null}));
}

export const SCENE_LIMIT=12, PROJECT_SECONDS_LIMIT=180;
export function sceneTotal(scenes){return scenes.reduce((sum,s)=>sum+Number(s.seconds||0),0);}
export function nextSceneDuration(scenes,supported,target){
 const remaining=Number(target)-sceneTotal(scenes);
 const capacity=PROJECT_SECONDS_LIMIT-sceneTotal(scenes);
 if(scenes.length>=SCENE_LIMIT)return null;
 const options=supported.filter(d=>Number.isInteger(d)&&d>0&&d<=capacity).sort((a,b)=>b-a);
 return options.find(d=>d<=remaining)??options[0]??null;
}
export function changeSceneDuration(scenes,id,seconds,supported){
 if(!supported.includes(seconds)||sceneTotal(scenes)-Number(scenes.find(s=>s.id===id)?.seconds||0)+seconds>PROJECT_SECONDS_LIMIT)return scenes;
 return scenes.map(s=>s.id===id&&s.seconds!==seconds?{...s,seconds,generationId:null}:s);
}

export function planStoryDurations(total,supported,script){
 const blocks=String(script||"").trim().split(/\n\s*\n|\n(?=\s*(?:scene|shot)\s+\d+[:.\-])/i).filter(p=>p.trim());
 if(blocks.length<2)return planSceneDurations(total,supported);
 const target=Number(total),count=blocks.length,options=[...new Set(supported.map(Number).filter(n=>Number.isInteger(n)&&n>0&&n<=30))].sort((a,b)=>a-b);
 if(count>SCENE_LIMIT||!Number.isInteger(target)||target<1||target>PROJECT_SECONDS_LIMIT)return null;
 const best=Array.from({length:count+1},()=>Array(target+1).fill(null));best[0][0]={cost:0,clips:[]};
 for(let i=1;i<=count;i++)for(let t=1;t<=target;t++)for(const d of options){
  const prev=t>=d?best[i-1][t-d]:null;if(!prev)continue;
  const cost=prev.cost+(d-target/count)**2;
  if(!best[i][t]||cost<best[i][t].cost)best[i][t]={cost,clips:[...prev.clips,d]};
 }
 return best[count][target]?.clips||null;
}

// Retain existing clips for exact prompt/duration matches, including reordered scenes.
export function reconcileScenePlan(previous,next){
 const used=new Set();
 return next.map(scene=>{
  const match=previous.find(old=>!used.has(old.id)&&old.seconds===scene.seconds&&old.prompt.trim()===scene.prompt.trim());
  if(!match)return scene;
  used.add(match.id);return {...scene,id:match.id,generationId:match.generationId||null};
 });
}
