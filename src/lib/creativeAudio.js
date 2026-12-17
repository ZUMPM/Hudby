// Local audio inputs for the creative editor. No upload or AI call occurs here.
export const AUDIO_ACCEPT="audio/*,.wav,.mp3,.m4a,.aac,.flac,.ogg,.opus,.weba,.aif,.aiff";
const TYPES={wav:"audio/wav",mp3:"audio/mpeg",m4a:"audio/mp4",aac:"audio/aac",flac:"audio/flac",ogg:"audio/ogg",opus:"audio/ogg",weba:"audio/webm",aif:"audio/aiff",aiff:"audio/aiff"};
export function normalizeAudioFile(file) {
  if(!file?.size)throw new Error("Choose a non-empty audio file.");
  if(file.size>20*1024*1024)throw new Error("Audio files must be 20 MB or smaller.");
  const ext=String(file.name||"").split(".").pop().toLowerCase();
  const type=file.type.startsWith("audio/")?file.type:(!file.type||file.type==="application/octet-stream"||file.type==="video/mp4")?TYPES[ext]:"";
  if(!type)throw new Error("Choose an audio file such as MP3, WAV, M4A or OGG.");
  return {name:file.name||"Audio track",blob:file.type===type?file:new Blob([file],{type})};
}
export function audioDurationLabel(seconds) {
  if(!Number.isFinite(seconds)||seconds<=0)return "";
  const n=Math.round(seconds);
  return Math.floor(n/60)+":"+String(n%60).padStart(2,"0");
}
export async function inspectAudioFile(file) {
  const asset=normalizeAudioFile(file);
  const url=URL.createObjectURL(asset.blob),audio=new Audio();
  try{
    const duration=await new Promise((resolve,reject)=>{
      const finish=(error,value)=>{clearTimeout(timer);audio.onloadedmetadata=null;audio.onerror=null;error?reject(error):resolve(value);};
      const timer=setTimeout(()=>finish(new Error("Audio could not be read. Try another file.")),10000);
      audio.onloadedmetadata=()=>finish(null,audio.duration);
      audio.onerror=()=>finish(new Error("This audio format could not be decoded by your browser."));
      audio.preload="metadata";audio.src=url;
    });
    if(!Number.isFinite(duration)||duration<=0)throw new Error("The audio file has no usable duration.");
    return {...asset,duration};
  }finally{audio.pause();audio.removeAttribute("src");audio.load();URL.revokeObjectURL(url);}
}
