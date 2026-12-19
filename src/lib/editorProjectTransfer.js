import {supabase} from "@/lib/supabaseClient";
let pending=null;
export async function stageEditorProject(project){
 const {data,error}=await supabase.auth.getUser();
 if(error||!data?.user?.id)throw Error("Sign in again to open the editor.");
 const id=crypto.randomUUID();
 pending={id,owner:data.user.id,project,expires:Date.now()+60000};
 return id;
}
export async function takeEditorProject(id,kind){
 if(!pending||pending.id!==id)return null;
 const entry=pending;pending=null;
 const {data,error}=await supabase.auth.getUser();
 if(error||data?.user?.id!==entry.owner||entry.expires<Date.now()||entry.project.kind!==kind)throw Error("Editor session expired. Reopen your media from Library.");
 return entry.project;
}
