import { supabase } from "@/lib/supabaseClient";
export const ELEMENT_TYPES = ["Character","Product","Location","Style","Brand","Object"];
const ID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const LIMIT=2*1024*1024, INPUT_LIMIT=20*1024*1024;
const FORMATS=["image/png","image/jpeg","image/webp"];
const bucket=()=>supabase.storage.from("chat-attachments");
async function owner(){
 const {data,error}=await supabase.auth.getUser();
 if(error||!data?.user?.id)throw new Error("Sign in again to access your Elements.");
 return data.user.id;
}
function paths(uid,id){
 if(!ID.test(id))throw new Error("Invalid element identifier.");
 return {manifest:uid+"/creative-elements/"+id+".json",image:uid+"/creative-element-assets/"+id+"/reference"};
}
function validate(record,id){
 if(record?.id!==id||record.version!==1||!ELEMENT_TYPES.includes(record.type)||!FORMATS.includes(record.mime)||typeof record.name!=="string"||!record.name.trim()||!Number.isFinite(record.bytes)||record.bytes<=0||record.bytes>LIMIT)throw new Error("Invalid saved element.");
 return record;
}
async function read(uid,id){
 const {data,error}=await bucket().download(paths(uid,id).manifest);
 if(error||!data)throw new Error("This saved element is unavailable.");
 return validate(JSON.parse(await data.text()),id);
}
// Store a compatible copy, not a temporary provider URL. Decode before storing.
async function prepareReference(blob){
 if(!blob?.size||blob.size>INPUT_LIMIT||!FORMATS.includes(blob.type))throw new Error("Use a PNG, JPG or WebP image up to 20 MB.");
 const url=URL.createObjectURL(blob),image=new Image();
 try{
  await new Promise((resolve,reject)=>{image.onload=()=>resolve(null);image.onerror=()=>reject(new Error("Could not decode the reference image."));image.src=url;});
  if(!image.naturalWidth||!image.naturalHeight||image.naturalWidth*image.naturalHeight>80_000_000)throw new Error("This image is too large to prepare safely.");
  if(blob.size<=LIMIT)return blob;
  let scale=Math.min(1,1600/Math.max(image.naturalWidth,image.naturalHeight));
  const canvas=document.createElement("canvas"),ctx=canvas.getContext("2d");
  if(!ctx)throw new Error("Could not prepare the image.");
  for(let attempt=0;attempt<6;attempt++){
   canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
   ctx.clearRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,0,0,canvas.width,canvas.height);
   const result=await new Promise(resolve=>canvas.toBlob(resolve,"image/webp",Math.max(.55,.92-attempt*.07)));
   if(result instanceof Blob&&result.size>0&&result.size<=LIMIT&&FORMATS.includes(result.type))return result;
   scale*=.76;
  }
  throw new Error("Could not optimize this reference below 2 MB. Try a smaller image.");
 }finally{URL.revokeObjectURL(url);}
}
export async function saveCreativeElement({name,type,description="",blob}){
 const uid=await owner(),id=crypto.randomUUID(),label=String(name||"").trim().slice(0,80);
 if(!label||!ELEMENT_TYPES.includes(type))throw new Error("Enter a name and choose an element type.");
 const reference=await prepareReference(blob);
 if(await owner()!==uid)throw new Error("Your account changed. Please try again.");
 const p=paths(uid,id),record={id,version:1,name:label,type,description:String(description||"").trim().slice(0,1000),mime:reference.type,bytes:reference.size,createdAt:new Date().toISOString()};
 const {error}=await bucket().upload(p.image,reference,{contentType:reference.type,upsert:false});
 if(error)throw error;
 try{
  const {error:manifestError}=await bucket().upload(p.manifest,new Blob([JSON.stringify(record)],{type:"application/json"}),{contentType:"application/json",upsert:false});
  if(manifestError)throw manifestError;
  return record;
 }catch(error){await bucket().remove([p.image]).catch(()=>{});throw error;}
}
export async function listCreativeElements(){
 const uid=await owner(),ids=[];
 for(let offset=0;offset<500;offset+=100){
  const {data,error}=await bucket().list(uid+"/creative-elements",{limit:100,offset,sortBy:{column:"created_at",order:"desc"}});
  if(error)throw error;
  ids.push(...(data||[]).map(item=>item.name.replace(/\.json$/,"")).filter(id=>ID.test(id)));
  if((data||[]).length<100)break;
 }
 const records=[];
 for(let i=0;i<ids.length;i+=8){
  const batch=await Promise.allSettled(ids.slice(i,i+8).map(async id=>{
   const record=await read(uid,id),{data,error}=await bucket().createSignedUrl(paths(uid,id).image,3600);
   return {...record,url:error?"":data?.signedUrl||""};
  }));
  for(const result of batch)if(result.status==="fulfilled")records.push(result.value);
 }
 if(ids.length&&!records.length)throw new Error("Saved Elements could not be loaded. Refresh and try again.");
 if(await owner()!==uid)throw new Error("Your account changed. Please refresh.");
 return records.sort((a,b)=>Date.parse(b.createdAt)-Date.parse(a.createdAt));
}
export async function openCreativeElement(id){
 const uid=await owner(),record=await read(uid,id),{data,error}=await bucket().download(paths(uid,id).image);
 if(error||!data?.size||data.size>LIMIT)throw new Error("This reference image is unavailable.");
 if(await owner()!==uid)throw new Error("Your account changed. Please refresh.");
 return {name:record.name,blob:new Blob([data],{type:record.mime})};
}
export async function deleteCreativeElement(id){
 const uid=await owner();await read(uid,id);
 const p=paths(uid,id),{error}=await bucket().remove([p.manifest,p.image]);
 if(error)throw error;
}
