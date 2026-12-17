// Editable HUDBY templates, adapted to the local media engine.
// Layout concepts from Canvix social templates and OpenReel editing recipes;
// see licenses/creative-editors.txt. No network or AI request is required.
const text = (id, value, x, y, size, color, font="sans-serif") => ({id,type:"text",text:value,x,y,size,color,font,opacity:100,hidden:false});
const shape = (id,x,y,size,color,opacity=100,height) => ({id,type:"rectangle",text:"",x,y,size,color,opacity,hidden:false,...(height===undefined?{}:{height})});
export const CREATIVE_TEMPLATES = [
  {id:"quote-card",kind:"image",category:"Social",name:"Editorial quote",ratio:"1:1",width:1080,height:1080,background:"#101c24",accent:"#73e0bc",headline:"Make it matter.",subtitle:"YOUR NAME · YOUR STORY",settings:{layers:[text("quote","“",19,20,22,"#73e0bc","serif"),text("headline","Make it matter.",50,48,11,"#f9f7f2","serif"),shape("rule",50,69,19,"#73e0bc",100,.45),text("byline","YOUR NAME · YOUR STORY",50,78,3.2,"#a7c9c1")]}},
  {id:"brand-poster",kind:"image",category:"Marketing",name:"Brand poster",ratio:"4:5",width:1080,height:1350,background:"#e9dfce",accent:"#a34738",headline:"NEW\nSEASON",subtitle:"THE COLLECTION",settings:{layers:[shape("band",50,79,100,"#a34738",100,25),text("label","THE COLLECTION",50,13,4,"#a34738"),text("title","NEW SEASON",50,39,12,"#2a241f"),text("cta","DISCOVER THE COLLECTION",50,79,4,"#ffffff")]}},
  {id:"product-launch",kind:"image",category:"Marketing",name:"Product launch",ratio:"1:1",width:1080,height:1080,background:"#24243a",accent:"#e7bd78",headline:"Introducing",subtitle:"THE NEXT EDITION",settings:{layers:[shape("footer",50,83,100,"#151525",90,29),text("title","Introducing",50,78,9,"#ffffff","serif"),text("subtitle","THE NEXT EDITION",50,91,3.4,"#e7bd78")]}},
  {id:"story-cover",kind:"image",category:"Social",name:"Story cover",ratio:"9:16",width:1080,height:1920,background:"#314445",accent:"#efe2b7",headline:"A new chapter",subtitle:"01 / THE STORY",settings:{layers:[shape("panel",50,80,100,"#172a2b",88,52),text("title","A new chapter",50,75,9,"#efe2b7","serif"),text("subtitle","01 / THE STORY",50,88,3.5,"#ffffff")]}},
  {id:"thumbnail",kind:"image",category:"Creator",name:"Video thumbnail",ratio:"16:9",width:1920,height:1080,background:"#19253e",accent:"#f2ce55",headline:"THE BIG IDEA",subtitle:"WATCH NOW",settings:{layers:[shape("highlight",50,54,90,"#f2ce55",95,19),text("title","THE BIG IDEA",50,54,10,"#182132"),text("label","WATCH NOW",50,83,4.5,"#ffffff")]}},
  {id:"announcement",kind:"image",category:"Marketing",name:"Announcement",ratio:"4:5",width:1080,height:1350,background:"#392e4a",accent:"#e5b6e9",headline:"Something new",subtitle:"COMING SOON",settings:{layers:[text("eyebrow","SAVE THE DATE",50,21,4,"#e5b6e9"),text("title","Something new",50,49,10,"#ffffff","serif"),shape("line",50,65,28,"#e5b6e9",100,.6),text("sub","COMING SOON",50,79,5,"#e5b6e9")]}},
  {id:"film-letterbox",kind:"video",category:"Cinema",name:"Cinematic frame",ratio:"Source",background:"#242830",accent:"#f0ba7d",headline:"CINEMATIC",subtitle:"Letterbox · warm grade",settings:{letterbox:10,brightness:105,contrast:115,saturation:105,caption:"",progressBar:false}},
  {id:"social-progress",kind:"video",category:"Social",name:"Social progress",ratio:"Source",background:"#233b39",accent:"#65dfba",headline:"YOUR STORY",subtitle:"Progress bar · title",settings:{letterbox:0,caption:"Your story",captionPosition:"bottom",captionBackground:"#121b1b",captionColor:"#ffffff",progressBar:true,progressColor:"#65dfba",brightness:100,contrast:100,saturation:100}},
  {id:"creator-intro",kind:"video",category:"Creator",name:"Creator title",ratio:"Source",background:"#343147",accent:"#c0a4ff",headline:"HELLO WORLD",subtitle:"Centered title · clean grade",settings:{letterbox:0,caption:"Hello world",captionPosition:"center",captionBackground:"#191629",captionColor:"#ffffff",progressBar:false,brightness:105,contrast:110,saturation:110}},
  {id:"product-reveal",kind:"video",category:"Marketing",name:"Product reveal",ratio:"Source",background:"#3a3026",accent:"#f0ce9b",headline:"INTRODUCING",subtitle:"Lower third · warm grade",settings:{letterbox:0,caption:"Introducing",captionPosition:"bottom",captionBackground:"#251b13",captionColor:"#f0ce9b",progressBar:false,brightness:110,contrast:110,saturation:115}},
  {id:"noir-film",kind:"video",category:"Cinema",name:"Film noir",ratio:"Source",background:"#272727",accent:"#e6e6e6",headline:"NOIR",subtitle:"Monochrome · letterbox",settings:{letterbox:8,caption:"",progressBar:false,brightness:95,contrast:140,saturation:0}},
  {id:"documentary",kind:"video",category:"Creator",name:"Documentary",ratio:"Source",background:"#253446",accent:"#b9d0e9",headline:"ON LOCATION",subtitle:"Lower third · natural color",settings:{letterbox:0,caption:"On location",captionPosition:"bottom",captionBackground:"#17212d",captionColor:"#ffffff",progressBar:false,brightness:100,contrast:105,saturation:90}},
];
export function getCreativeTemplate(id,kind) {return CREATIVE_TEMPLATES.find(t=>t.id===id&&(!kind||t.kind===kind))||null;}
export function templateSettings(template) {
  if(!template)return {};
  if(template.kind==="image")return {...template.settings,ratio:template.ratio,layers:template.settings.layers.map(layer=>({...layer}))};
  return {...template.settings};
}
export async function blankDesign(template) {
  if(!template||template.kind!=="image")throw new Error("Choose an image template.");
  const canvas=document.createElement("canvas");canvas.width=template.width;canvas.height=template.height;
  const ctx=canvas.getContext("2d");ctx.fillStyle=template.background;ctx.fillRect(0,0,canvas.width,canvas.height);
  const blob=await new Promise((resolve,reject)=>canvas.toBlob(value=>value?resolve(value):reject(new Error("Could not create design.")),"image/png"));
  return {kind:"image",name:template.name,source:{name:template.name+".png",blob},settings:templateSettings(template),initialTab:"Layers"};
}
export function editorStartOptions(kind,tool,template) {
  const tabs=kind==="image"?["Adjust","Filters","Layers"]:["Clip","Color","Audio","Text"];
  return {settings:templateSettings(template),initialTab:tabs.includes(tool)?tool:template?(kind==="image"?"Layers":"Text"):tabs[0]};
}
