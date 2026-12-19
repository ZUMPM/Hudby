import { applyPresetToImageData } from "./creativeImageFilters.js";

export const IMAGE_DEFAULTS = { ratio: "original", rotation: 0, flipX: false, flipY: false, brightness: 100, contrast: 100, saturation: 100, filter: "none", intensity: 100, layers: [] };
export const VIDEO_DEFAULTS = { segments: [], brightness: 100, contrast: 100, saturation: 100, speed: 1, originalVolume: 100, musicVolume: 40, voiceVolume: 100, musicOffset: 0, voiceOffset: 0, caption: "", captionColor: "#ffffff", captionPosition: "bottom", captionBackground: "#000000", letterbox: 0, progressBar: false, progressColor: "#65dfba" };
// Color-only adaptations of OpenReel filter presets. No unsupported grain,
// sharpen, or vignette effects are advertised. See licenses/creative-editors.txt.
export const VIDEO_LOOKS = [
  ["Original", 100, 100, 100], ["Film noir", 95, 140, 0],
  ["Blockbuster", 105, 120, 115], ["Retro", 105, 90, 85],
  ["Moody", 85, 125, 75], ["Golden hour", 110, 105, 120],
  ["Vibrant", 105, 115, 140], ["Muted", 105, 95, 60],
];
export const IMAGE_FILTERS = [["none","Original"],["grayscale","Mono"],["warm","Warm"],["cool","Cool"],["vintage","Vintage"],["blur","Blur"],["sharpen","Sharpen"],["vignette","Vignette"]];
export const clamp = (n, low, high) => Math.min(high, Math.max(low, Number(n) || 0));
export const filterCSS = (s) => "brightness(" + s.brightness + "%) contrast(" + s.contrast + "%) saturate(" + s.saturation + "%)";
export const durationOf = (segments, speed = 1) => segments.reduce((sum, clip) => sum + (clip.end - clip.start) / speed, 0);
export function splitClip(segments, index, time) {
  const clip = segments[index];
  if (!clip || time - clip.start < .08 || clip.end - time < .08) return segments;
  return [...segments.slice(0,index), { start: clip.start, end: time }, { start: time, end: clip.end }, ...segments.slice(index+1)];
}
export function formatTime(value) {
  const tenths = Number.isFinite(Number(value)) ? Math.max(0, Math.round(Number(value)*10)) : 0;
  return String(Math.floor(tenths/600)).padStart(2,"0")+":"+String(Math.floor(tenths%600/10)).padStart(2,"0")+"."+String(tenths%10);
}
export function drawImageEdit(canvas, image, s, limit = 4096, overlayImages = {}) {
  const sideways = s.rotation % 180 !== 0;
  const iw = sideways ? image.naturalHeight : image.naturalWidth;
  const ih = sideways ? image.naturalWidth : image.naturalHeight;
  let w = iw, h = ih;
  if (s.ratio !== "original") {
    const [a,b] = s.ratio.split(":").map(Number);
    if (a > 0 && b > 0) { const r = a/b; if (w/h > r) w = h*r; else h = w/r; }
  }
  const scale = Math.min(1, limit / Math.max(w,h));
  canvas.width = Math.max(1, Math.round(w*scale)); canvas.height = Math.max(1, Math.round(h*scale));
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.save(); ctx.translate(canvas.width/2,canvas.height/2); ctx.scale(s.flipX ? -1 : 1,s.flipY ? -1 : 1); ctx.rotate(s.rotation*Math.PI/180); ctx.filter = filterCSS(s);
  ctx.drawImage(image,-image.naturalWidth*scale/2,-image.naturalHeight*scale/2,image.naturalWidth*scale,image.naturalHeight*scale); ctx.restore();
  if (s.filter !== "none") { const pixels = ctx.getImageData(0,0,canvas.width,canvas.height); applyPresetToImageData(pixels,s.filter,s.intensity/100); ctx.putImageData(pixels,0,0); }
  for (const layer of s.layers) {
    if (layer.hidden) continue;
    const x = layer.x/100*canvas.width, y = layer.y/100*canvas.height;
    ctx.save(); ctx.fillStyle = layer.color; ctx.globalAlpha = layer.opacity/100;
    if (layer.type === "image") {
      const overlay=overlayImages[layer.id];
      if(overlay?.naturalWidth && overlay?.naturalHeight) {
        const width=clamp(Number(layer.size)||25,2,100)/100*canvas.width;
        const height=width*overlay.naturalHeight/overlay.naturalWidth;
        ctx.drawImage(overlay,x-width/2,y-height/2,width,height);
      }
    } else if (layer.type === "text") { ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.font = "600 " + Math.max(10, layer.size/100*canvas.width) + "px " + (layer.font || "sans-serif"); ctx.fillText(layer.text,x,y,canvas.width*.95); }
    else { const lw = layer.size/100*canvas.width, lh = Number.isFinite(layer.height) ? layer.height/100*canvas.height : lw * .65; if (layer.type === "circle") { ctx.beginPath();ctx.arc(x,y,lw/2,0,Math.PI*2);ctx.fill(); } else ctx.fillRect(x-lw/2,y-lh/2,lw,lh); }
    ctx.restore();
  }
}
export function downloadBlob(blob, name) {
  const url = URL.createObjectURL(blob), link = document.createElement("a");
  link.href = url; link.download = name; document.body.appendChild(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url),1000);
}
export function canvasBlob(canvas, mime="image/png") {
  return new Promise((resolve,reject)=>canvas.toBlob((blob)=>blob ? resolve(blob) : reject(new Error("Could not render image.")),mime,.92));
}
function waitFor(el, event, timeout=12000) {
  return new Promise((resolve,reject)=>{
    const clear=()=>{clearTimeout(timer);el.removeEventListener(event,ok);el.removeEventListener("error",fail);};
    const ok=()=>{clear();resolve();}, fail=()=>{clear();reject(new Error("Media could not be decoded."));};
    const timer=setTimeout(fail,timeout); el.addEventListener(event,ok,{once:true});el.addEventListener("error",fail,{once:true});
  });
}
async function seek(el,time) {
  if (Math.abs(el.currentTime-time)<.02 && el.readyState>=2) return;
  const done=waitFor(el,"seeked");el.currentTime=time;await done;
}
export async function renderVideo({ source, music, voice, settings:s, signal, onProgress }) {
  if (typeof MediaRecorder === "undefined" || !HTMLCanvasElement.prototype.captureStream || !window.AudioContext) throw new Error("Video export is not supported in this browser. Use a current Chrome or Edge browser.");
  if (!s.segments.length) throw new Error("Add a video segment before exporting.");
  const mime=["video/mp4","video/webm;codecs=vp9,opus","video/webm;codecs=vp8,opus","video/webm"].find((type)=>MediaRecorder.isTypeSupported(type));
  if (!mime) throw new Error("No supported video encoder is available.");
  const url=URL.createObjectURL(source.blob), video=document.createElement("video");video.playsInline=true;video.preload="auto";
  let audio, recorder, stream, raf, recording;
  try {
    audio=new AudioContext(); await audio.resume();
    const loaded=waitFor(video,"loadeddata");video.src=url;await loaded;
    const canvas=document.createElement("canvas"), scale=Math.min(1,1920/Math.max(video.videoWidth,video.videoHeight));
    canvas.width=Math.max(2,Math.floor(video.videoWidth*scale/2)*2); canvas.height=Math.max(2,Math.floor(video.videoHeight*scale/2)*2);
    const ctx=canvas.getContext("2d"), destination=audio.createMediaStreamDestination(), gain=audio.createGain();
    gain.gain.value=s.originalVolume/100;audio.createMediaElementSource(video).connect(gain).connect(destination);
    const tracks=[];
    for (const [asset,volume,offset] of [[music,s.musicVolume,s.musicOffset],[voice,s.voiceVolume,s.voiceOffset]]) {
      if (!asset) continue;
      const buffer=await audio.decodeAudioData(await asset.blob.arrayBuffer());
      tracks.push({buffer,volume,offset});
    }
    stream=canvas.captureStream(30);destination.stream.getAudioTracks().forEach((track)=>stream.addTrack(track));
    const total=durationOf(s.segments,s.speed), chunks=[];
    const paint=(progress=0)=>{ctx.filter=filterCSS(s);ctx.drawImage(video,0,0,canvas.width,canvas.height);ctx.filter="none";const w=canvas.width,h=canvas.height,bar=clamp(s.letterbox,0,20)/100*h;if(bar){ctx.fillStyle="#000";ctx.fillRect(0,0,w,bar);ctx.fillRect(0,h-bar,w,bar);}if(s.caption){const center=s.captionPosition==="center"?.5:s.captionPosition==="top"?.15:.82;ctx.save();ctx.globalAlpha=.78;ctx.fillStyle=s.captionBackground||"#000000";ctx.fillRect(w*.05,h*(center-.065),w*.9,h*.13);ctx.restore();ctx.textAlign="center";ctx.textBaseline="middle";ctx.font="600 "+Math.max(16,w*.04)+"px sans-serif";ctx.fillStyle=s.captionColor;ctx.fillText(s.caption,w/2,h*center,w*.84);}if(s.progressBar){ctx.fillStyle=s.progressColor||"#65dfba";ctx.fillRect(0,h-Math.max(3,h*.012),w*clamp(progress,0,1),Math.max(3,h*.012));}};
    await seek(video,s.segments[0].start);paint();
    recorder=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:5000000});
    recording=new Promise((resolve,reject)=>{recorder.ondataavailable=(event)=>{if(event.data.size)chunks.push(event.data);};recorder.onstop=()=>resolve(new Blob(chunks,{type:recorder.mimeType||mime}));recorder.onerror=()=>reject(new Error("Video encoding failed."));});
    recorder.start(250);
    let elapsed=0;
    for (const clip of s.segments) {
      if(signal.aborted)throw new Error("Export cancelled.");
      await seek(video,clip.start); video.playbackRate=s.speed;
      const clipLength=(clip.end-clip.start)/s.speed;
      const nodes=[];
      for(const track of tracks){const from=Math.max(0,elapsed-track.offset), delay=Math.max(0,track.offset-elapsed);const length=Math.min(clipLength-delay,track.buffer.duration-from);if(length<=0)continue;const node=audio.createBufferSource(), level=audio.createGain();node.buffer=track.buffer;level.gain.value=track.volume/100;node.connect(level).connect(destination);node.start(audio.currentTime+delay,from,length);nodes.push(node);}
      try {
        await video.play();
        await new Promise((resolve,reject)=>{
          const start=performance.now();let lastTime=video.currentTime,lastProgress=start;
          const frame=()=>{if(signal.aborted){reject(new Error("Export cancelled."));return;}if(video.currentTime>lastTime+.01){lastTime=video.currentTime;lastProgress=performance.now();}if(performance.now()-lastProgress>12000){reject(new Error("Video playback stalled during export."));return;}const progress=Math.min(1,(elapsed+(video.currentTime-clip.start)/s.speed)/total);paint(progress);onProgress(Math.min(.99,progress));if(video.currentTime>=clip.end-.025||video.ended||performance.now()-start>(clipLength+4)*1000){resolve();return;}raf=requestAnimationFrame(frame);};frame();
        });
      } finally {video.pause();for(const node of nodes){try{node.stop();}catch{/* already ended */}}}
      elapsed+=clipLength;
    }
    recorder.stop();const blob=await recording;if(!blob.size)throw new Error("Video export was empty.");onProgress(1);return blob;
  } finally {cancelAnimationFrame(raf);video.pause();video.removeAttribute("src");video.load();if(recorder?.state==="recording")recorder.stop();if(recording)recording.catch(()=>{});stream?.getTracks().forEach((track)=>track.stop());if(audio)await audio.close().catch(()=>{});URL.revokeObjectURL(url);}
}
