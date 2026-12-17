// Compose completed scenes into a single downloadable video in the browser.
// No provider requests, new credit charges, or shared storage are involved.
function waitEvent(el,event,signal,timeout=20000){
 return new Promise((resolve,reject)=>{
  const cleanup=()=>{clearTimeout(timer);el.removeEventListener(event,ok);el.removeEventListener("error",fail);signal.removeEventListener("abort",abort);};
  const ok=()=>{cleanup();resolve(null);},fail=()=>{cleanup();reject(new Error("Could not decode a scene."));},abort=()=>{cleanup();reject(new Error("Assembly cancelled."));};
  const timer=setTimeout(fail,timeout);el.addEventListener(event,ok,{once:true});el.addEventListener("error",fail,{once:true});signal.addEventListener("abort",abort,{once:true});if(signal.aborted)abort();
 });
}
export async function assembleSceneMovie({scenes,load,signal,onProgress}){
 if(!scenes.length||scenes.length>12)throw new Error("Choose between 1 and 12 completed scenes.");
 if(typeof MediaRecorder==="undefined"||!HTMLCanvasElement.prototype.captureStream||!window.AudioContext)throw new Error("Video assembly requires a current Chrome or Edge browser.");
 const mime=["video/mp4","video/webm;codecs=vp9,opus","video/webm;codecs=vp8,opus","video/webm"].find(t=>MediaRecorder.isTypeSupported(t));
 if(!mime)throw new Error("No supported video encoder is available.");
 const audio=new AudioContext(),video=document.createElement("video"),canvas=document.createElement("canvas");
 video.playsInline=true;video.preload="auto";
 let url="",stream,recorder,recording,raf=0,actual=0;
 const chunks=[];
 try{
  await audio.resume();if(audio.state!=="running")throw new Error("Enable audio playback in your browser and try again.");
  const destination=audio.createMediaStreamDestination(),source=audio.createMediaElementSource(video);source.connect(destination);
  const ctx=canvas.getContext("2d");if(!ctx)throw new Error("Canvas is unavailable.");
  const paint=()=>{const w=canvas.width,h=canvas.height,scale=Math.min(w/video.videoWidth,h/video.videoHeight),dw=video.videoWidth*scale,dh=video.videoHeight*scale;ctx.fillStyle="#000";ctx.fillRect(0,0,w,h);ctx.drawImage(video,(w-dw)/2,(h-dh)/2,dw,dh);};
  for(let i=0;i<scenes.length;i++){
   if(signal.aborted)throw new Error("Assembly cancelled.");
   onProgress("Loading scene "+(i+1)+" / "+scenes.length);
   const asset=await load(scenes[i],signal);if(signal.aborted)throw new Error("Assembly cancelled.");
   if(!asset?.blob?.size||!asset.blob.type.startsWith("video/")||asset.blob.size>150*1024*1024)throw new Error("Scene "+(i+1)+" is unavailable or too large to assemble.");
   url=URL.createObjectURL(asset.blob);const loaded=waitEvent(video,"loadeddata",signal);video.src=url;await loaded;
   if(!Number.isFinite(video.duration)||video.duration<=0||video.duration>180||actual+video.duration>195||!video.videoWidth||!video.videoHeight)throw new Error("Unexpected video duration or format in scene "+(i+1)+".");
   if(!recorder){const scale=Math.min(1,1920/Math.max(video.videoWidth,video.videoHeight));canvas.width=Math.max(2,Math.floor(video.videoWidth*scale/2)*2);canvas.height=Math.max(2,Math.floor(video.videoHeight*scale/2)*2);paint();stream=canvas.captureStream(30);destination.stream.getAudioTracks().forEach(t=>stream.addTrack(t));recorder=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:5000000});recording=new Promise((resolve,reject)=>{recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};recorder.onstop=()=>resolve(new Blob(chunks,{type:recorder.mimeType||mime}));recorder.onerror=()=>reject(new Error("Video encoding failed."));});recording.catch(()=>{});recorder.start(250);}
   else{paint();const resumed=waitEvent(recorder,"resume",signal);recorder.resume();await resumed;}
   await video.play();
   await new Promise((resolve,reject)=>{
    let last=video.currentTime,lastMove=performance.now(),settled=false;
    const finish=err=>{if(settled)return;settled=true;clearInterval(watchdog);cancelAnimationFrame(raf);signal.removeEventListener("abort",abort);video.removeEventListener("ended",end);video.removeEventListener("error",fail);err?reject(err):resolve(null);};
    const abort=()=>finish(new Error("Assembly cancelled.")),end=()=>{paint();finish(null);},fail=()=>finish(new Error("Scene playback failed."));
    const watchdog=setInterval(()=>{if(video.currentTime>last+.01){last=video.currentTime;lastMove=performance.now();}if(document.hidden||performance.now()-lastMove>15000)finish(new Error("Keep this tab visible while assembling the video."));},1000);
    const draw=()=>{if(settled)return;paint();onProgress("Assembling "+(i+1)+" / "+scenes.length+" · "+Math.round(video.currentTime/video.duration*100)+"%");raf=requestAnimationFrame(draw);};
    signal.addEventListener("abort",abort,{once:true});video.addEventListener("ended",end,{once:true});video.addEventListener("error",fail,{once:true});if(signal.aborted)abort();else if(video.ended)end();else draw();
   });
   actual+=video.duration;video.pause();
   if(i<scenes.length-1){const paused=waitEvent(recorder,"pause",signal);recorder.pause();await paused;}
   video.removeAttribute("src");video.load();URL.revokeObjectURL(url);url="";
  }
  recorder.stop();const blob=await recording;if(!blob?.size)throw new Error("The assembled video was empty.");
  return {blob,duration:actual};
 }finally{cancelAnimationFrame(raf);video.pause();video.removeAttribute("src");video.load();if(url)URL.revokeObjectURL(url);if(recorder&&recorder.state!=="inactive")recorder.stop();stream?.getTracks().forEach(t=>t.stop());await audio.close().catch(()=>{});}
}
