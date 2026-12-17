// Plan only: every clip is submitted independently through the existing priced generator.
export function planSceneDurations(total, supported, maxScenes=12){
 const target=Number(total), options=[...new Set(supported.map(Number).filter(n=>Number.isInteger(n)&&n>0&&n<=30))].sort((a,b)=>b-a);
 if(!Number.isInteger(target)||target<1||target>180||!options.length)return null;
 const best=Array(target+1).fill(null);best[0]=[];
 for(let t=1;t<=target;t++){for(const d of options){if(t>=d&&best[t-d]&&best[t-d].length<maxScenes){const candidate=[...best[t-d],d];if(!best[t]||candidate.length<best[t].length)best[t]=candidate;}}}
 return best[target]?.sort((a,b)=>b-a)||null;
}
export function createScenePlan(total,supported,script){
 const durations=planSceneDurations(total,supported);
 if(!durations)return null;
 const parts=String(script||"").trim().split(/\n\s*\n|\n(?=\s*(?:scene|shot)\s+\d+[:.\-])/i).map(p=>p.trim()).filter(Boolean);
 return durations.map((seconds,i)=>({id:crypto.randomUUID(),seconds,prompt:parts.length===durations.length?parts[i]:"",generationId:null}));
}
