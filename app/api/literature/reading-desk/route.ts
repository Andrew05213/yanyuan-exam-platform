import {isRecord,isSafeInteger} from "../../../../lib/value-guards";
import {storage} from "../../../../db/store";
import {AccessError,fail,principal,privateHeaders,readLimitedText,sameOrigin} from "../../../../lib/user-access";
import {readingId,validateDesk} from "../../../../lib/literature-reading-desk";
export const dynamic="force-dynamic";
const reply=(data:unknown)=>Response.json(data,{headers:privateHeaders});
function key(request:Request){
 const owner=principal(request).id,work=new URL(request.url).searchParams.get("work");
 if(!readingId(work))throw new AccessError("作品编号无效。",400);
 return [owner,work] as const;
}
export async function GET(request:Request){try{
 const [owner,work]=key(request);
 const row=await storage().prepare("SELECT revision,payload FROM literature_reading_desks WHERE user_id=? AND work_id=?").bind(owner,work).first<{revision:number;payload:string}>();
 return reply(row?{revision:row.revision,desk:JSON.parse(row.payload)}:{revision:0,desk:null});
}catch(e){return fail(e,"研习记录暂不可用。");}}
export async function PUT(request:Request){try{
 sameOrigin(request);const [owner,work]=key(request);let b:unknown;
 try{b=JSON.parse(await readLimitedText(request,500000));}catch(e){if(e instanceof AccessError)throw e;throw new AccessError("数据格式无效。",400);}
 if(!isRecord(b))throw new AccessError("数据格式无效。",400);
 const desk=validateDesk(b.desk),revision=b.revision;
 if(!desk||!isSafeInteger(revision)||revision<0||desk.passages.some(p=>p.original.trim()||p.translation.trim())&&b.rightsConfirmed!==true)throw new AccessError("请核对选段、版本来源及使用授权。",400);
 const db=storage(),payload=JSON.stringify(desk);
 const row=revision===0?await db.prepare("INSERT INTO literature_reading_desks(user_id,work_id,revision,payload) VALUES(?,?,1,?) ON CONFLICT(user_id,work_id) DO NOTHING RETURNING revision").bind(owner,work,payload).first<{revision:number}>():await db.prepare("UPDATE literature_reading_desks SET revision=revision+1,payload=? WHERE user_id=? AND work_id=? AND revision=? RETURNING revision").bind(payload,owner,work,revision).first<{revision:number}>();
 if(!row)throw new AccessError("云端已更新。当前草稿保留；请先导出，再重新读取云端版本。",409);
 return reply({revision:row.revision});
}catch(e){return fail(e,"研习记录保存失败。");}}
