import {assembleSceneMovie} from "./sceneMovie.js";
const IMAGE_TYPES=["image/png","image/jpeg","image/webp"];
const VIDEO_TYPES=["video/mp4","video/webm"];
export function assertImportableMedia(asset,kind){
 if(!asset?.blob?.size)throw new Error("Choose media from your Library.");
 const type=asset.blob.type.split(";")[0].toLowerCase();
 if(kind==="image"&&!IMAGE_TYPES.includes(type))throw new Error("Choose a PNG, JPEG or WebP image.");
 if(kind==="video"&&!VIDEO_TYPES.includes(type))throw new Error("Choose an MP4 or WebM clip.");
 if(asset.blob.size>100*1024*1024)throw new Error("The 100 MB import limit was exceeded.");
 return type;
}
/** @param {{blob:Blob,name?:string}} asset
 * @param {{signal?:AbortSignal,onProgress?:(message:string)=>void}} [options] */
export async function renderStillImageClip(asset,{signal,onProgress=()=>{}}={}){
 assertImportableMedia(asset,"image");
 if(typeof MediaRecorder==="undefined"||!HTMLCanvasElement.prototype.captureStream)throw new Error("Add still video clips using current Chrome or Edge.");
 const mime=["video/mp4","video/webm;codecs=vp9","video/webm;codecs=vp8","video/webm"].find(t=>MediaRecorder.isTypeSupported(t));
 if(!mime)throw new Error("This browser does not support local video encoding.");
 const image=await createImageBitmap(asset.blob),scale=Math.min(1,1280/Math.max(image.width,image.height));
 const canvas=document.createElement("canvas");canvas.width=Math.max(2,Math.round(image.width*scale/2)*2);canvas.height=Math.max(2,Math.round(image.height*scale/2)*2);
 const ctx=canvas.getContext("2d"),stream=canvas.captureStream(30),chunks=[];
 let raf=0,recorder=null,finished=false;
 try{
  if(!ctx)throw new Error("Image canvas unavailable.");
  recorder=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:2400000});
  const recording=new Promise((resolve,reject)=>{
   recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
   recorder.onstop=()=>resolve(new Blob(chunks,{type:recorder.mimeType||mime}));
   recorder.onerror=()=>reject(new Error("Could not encode the still image."));
  });
  ctx.drawImage(image,0,0,canvas.width,canvas.height);recorder.start(100);
  const duration=3000,start=performance.now();
  await new Promise((resolve,reject)=>{
   let last=0;
   const finish=err=>{if(finished)return;finished=true;cancelAnimationFrame(raf);signal?.removeEventListener("abort",abort);err?reject(err):resolve();};
   const abort=()=>finish(new Error("Media import cancelled."));
   const frame=now=>{
    if(finished)return;
    if(document.hidden)return finish(new Error("Keep the editor visible while importing."));
    ctx.drawImage(image,0,0,canvas.width,canvas.height);
    if(now-last>250){onProgress("Preparing image clip · "+Math.min(100,Math.floor((now-start)/duration*100))+"%");last=now;}
    if(now-start>=duration)return finish(null);
    raf=requestAnimationFrame(frame);
   };
   signal?.addEventListener("abort",abort,{once:true});
   if(signal?.aborted)abort();else raf=requestAnimationFrame(frame);
  });
  recorder.stop();const blob=await recording;
  if(!blob.size)throw new Error("The image clip was empty.");
  return {name:"still-image."+(blob.type.includes("mp4")?"mp4":"webm"),blob};
 }finally{
  cancelAnimationFrame(raf);if(recorder&&recorder.state!=="inactive")recorder.stop();
  stream.getTracks().forEach(t=>t.stop());image.close();
 }
}
/** @param {{blob:Blob,name?:string}} source
 * @param {{blob:Blob,name?:string}} imported
 * @param {{signal?:AbortSignal,onProgress?:(message:string)=>void}} [options] */
export async function appendToVideoSource(source,imported,{signal,onProgress=()=>{}}={}){
 assertImportableMedia(source,"video");
 const kind=imported?.blob?.type?.startsWith("image/")?"image":"video";
 assertImportableMedia(imported,kind);
 const asset=kind==="image"?await renderStillImageClip(imported,{signal,onProgress}):imported;
 if(signal?.aborted)throw new Error("Import cancelled.");
 if(source.blob.size+asset.blob.size>120*1024*1024)throw new Error("Combined video exceeds the 120 MB import limit.");
 const result=await assembleSceneMovie({
  scenes:[{id:"source",seconds:0},{id:"imported",seconds:0}],
  signal:signal||new AbortController().signal,onProgress,
  load:async scene=>({blob:scene.id==="source"?source.blob:asset.blob}),
 });
 if(result.scenes.length!==2||result.scenes[1].end<=result.scenes[1].start)throw new Error("Could not append the media.");
 return {
  source:{name:"edited-movie."+(result.blob.type.includes("mp4")?"mp4":"webm"),blob:result.blob},
  segment:{start:result.scenes[1].start,end:result.scenes[1].end,label:(kind==="image"?"Still: ":"")+String(imported.name||"Imported clip").slice(0,80)},
  originalDuration:result.scenes[0].end,
 };
}
