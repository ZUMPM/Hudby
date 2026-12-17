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
 const durations=planSceneDurations(total,supported);
 if(!durations)return null;
 const parts=splitSceneScript(script,durations.length);
 return durations.map((seconds,i)=>({id:crypto.randomUUID(),seconds,prompt:parts[i],generationId:null}));
}
