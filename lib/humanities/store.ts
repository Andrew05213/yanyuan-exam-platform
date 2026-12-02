import {storage} from "../../db/store";
import {AccessError} from "../user-access";
export async function version(owner:string,id:string,rev:number){
  const row=await storage().prepare("SELECT v.*,c.body FROM dh_text_versions v JOIN dh_content c USING(user_id,digest) WHERE v.user_id=? AND text_id=? AND revision=?").bind(owner,id,rev).first<{metadata:string;body:string;revision:number;digest:string}>();
  if(!row)throw new AccessError("找不到此版本。",404);
  return {...row,metadata:JSON.parse(row.metadata)};
}
export async function saveAnalysis(owner:string,id:string,revision:number,kind:string,result:unknown){
  const key=crypto.randomUUID();
  await storage().prepare("INSERT INTO dh_analyses VALUES(?,?,?,?,?,?,?)").bind(owner,key,id,revision,kind,JSON.stringify(result),new Date().toISOString()).run();
  return key;
}
