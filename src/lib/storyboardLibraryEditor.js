import {supabase} from "@/lib/supabaseClient";
import {assembleSceneMovie,storyboardEditorProject} from "@/lib/sceneMovie";

/**
 * Reconstruct the complete editable movie from one numbered Library scene.
 * Auth, ownership and signed media links are verified by the existing videoStudio
 * endpoint for each scene; no cross-user URLs or storage secrets are persisted.
 * @param {any} generation
 * @param {any[]} history
 * @param {{signal?:AbortSignal,onProgress?:(message:string)=>void}} [options]
 */
export async function openStoryboardFromLibrary(generation, history, {signal,onProgress=()=>{}}={}) {
 const info=generation?.settings?.storyboard;
 if(!info?.id||!Number.isInteger(info.index)||!Number.isInteger(info.total)||info.total<1||info.total>12||info.index<1||info.index>info.total)
   throw new Error("This video has no valid storyboard information.");
 const group=(history||[]).filter(g=>g.settings?.storyboard?.id===info.id&&
   Number.isInteger(g.settings.storyboard.index)&&g.settings.storyboard.total===info.total);
 const byIndex=new Map(group.map(g=>[g.settings.storyboard.index,g]));
 const ordered=Array.from({length:info.total},(_,index)=>byIndex.get(index+1));
 const ready=ordered.filter(g=>g&&["completed","completed_settlement_pending"].includes(g.status)&&
   Date.parse(g.expires_at||g.settings?.expires_at||"9999-01-01T00:00:00Z")>Date.now()).length;
 if(ready!==info.total)throw new Error("Only "+ready+" of "+info.total+" scenes are ready and available. Return to Video Studio to finish or regenerate the missing scenes before editing the full movie.");
 const {data:auth,error}=await supabase.auth.getUser();
 const uid=auth?.user?.id;
 if(error||!uid)throw new Error("Sign in again to edit your storyboard.");
 if(signal?.aborted)throw new Error("Storyboard opening cancelled.");
 const movie=await assembleSceneMovie({
  scenes:ordered.map((g,index)=>({id:info.id+":"+(index+1),generationId:g.id,prompt:g.prompt||"",seconds:Number(g.settings?.duration)||0})),
  signal:signal||new AbortController().signal,onProgress,
  load:async(scene,requestSignal)=>{
   const {data}=await supabase.auth.getSession();
   if(data?.session?.user?.id!==uid||!data.session.access_token)throw new Error("Your account session changed. Sign in again.");
   const response=await fetch(import.meta.env.VITE_SUPABASE_URL+"/functions/v1/videoStudio?action=content&id="+encodeURIComponent(scene.generationId),{
     headers:{Authorization:"Bearer "+data.session.access_token,apikey:import.meta.env.VITE_SUPABASE_ANON_KEY},
     signal:requestSignal,cache:"no-store"
   });
   if(!response.ok)throw new Error("Scene "+scene.generationId+" is no longer available. Refresh your Library.");
   return {blob:await response.blob()};
  }
 });
 if(signal?.aborted)throw new Error("Storyboard opening cancelled.");
 return storyboardEditorProject(movie,"Storyboard movie",info.index-1);
}
