import {storage} from "../../../db/store";
import {principal,sameOrigin,readLimitedText,AccessError,privateHeaders,fail} from "../../../lib/user-access";
import {detectLanguage,languages,statistics,type Language} from "../../../lib/humanities/statistics";
export const dynamic="force-dynamic";
const reply=(value:unknown)=>Response.json(value,{headers:privateHeaders});
function invalid(message:string):never{throw new AccessError(message,400);}
function field(value:unknown,max:number,required=false){
  if(typeof value!=="string"||value.length>max||(required&&!value.trim()))invalid("字段为空或超过长度限制。");
  return value;
}
const latest="SELECT text_id,MAX(revision) revision,metadata,created_at FROM dh_text_versions WHERE user_id=? GROUP BY text_id";
async function version(owner:string,id:string,rev:number){
  const row=await storage().prepare("SELECT v.*,c.body FROM dh_text_versions v JOIN dh_content c USING(user_id,digest) WHERE v.user_id=? AND text_id=? AND revision=?").bind(owner,id,rev).first<{metadata:string;body:string;revision:number;digest:string}>();
  if(!row)throw new AccessError("找不到此版本。",404);
  return {...row,metadata:JSON.parse(row.metadata)};
}
export async function GET(request:Request){try{
  const owner=principal(request).id,q=new URL(request.url).searchParams,db=storage();
  if(q.has("run")){
    const row=await db.prepare("SELECT * FROM dh_analyses WHERE user_id=? AND id=?").bind(owner,q.get("run")).first<{result:string}>();
    if(!row)throw new AccessError("记录不存在。",404);
    return reply({...row,result:JSON.parse(row.result)});
  }
  if(q.has("id")){
    const doc=await version(owner,q.get("id")!,Number(q.get("revision")));
    const {results:history}=await db.prepare("SELECT id,kind,revision,created_at FROM dh_analyses WHERE user_id=? AND text_id=? ORDER BY created_at DESC").bind(owner,q.get("id")).all();
    return reply({doc,history});
  }
  return reply((await db.prepare(latest+" ORDER BY created_at DESC").bind(owner).all()).results);
}catch(e){return fail(e,"读取分析资料失败。");}}
export async function POST(request:Request){try{
  sameOrigin(request);const owner=principal(request).id,db=storage();
  const raw=await readLimitedText(request,300000);
  let b;try{b=JSON.parse(raw);}catch{invalid("请求格式无效。");}
  if(!b||typeof b!=="object")invalid("请求格式无效。");
  const id=field(b.id,100,true),rev=b.revision,now=new Date().toISOString();
  if(!Number.isSafeInteger(rev)||rev<0)invalid("版本无效。");
  if(b.action==="save"){
    const body=field(b.body,32000,true),m=b.metadata;
    if(!m||!Object.hasOwn(languages,m.language)||!["paste","txt","docx","pdf"].includes(m.format))invalid("语言或格式无效。");
    const metadata={title:field(m.title,180,true),author:field(m.author,180),source:field(m.source,500,true),tags:field(m.tags,500),format:m.format,language:m.language==="und"?detectLanguage(body):m.language};
    const hash=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(body));
    const digest=Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,"0")).join("");
    const [,saved]=await db.batch([
      db.prepare("INSERT OR IGNORE INTO dh_content VALUES(?,?,?)").bind(owner,digest,body),
      db.prepare("INSERT INTO dh_text_versions SELECT ?,?,?,?,?,? WHERE (SELECT COALESCE(MAX(revision),0) FROM dh_text_versions WHERE user_id=? AND text_id=?)=?").bind(owner,id,rev+1,digest,JSON.stringify(metadata),now,owner,id,rev),
      db.prepare("DELETE FROM dh_content WHERE user_id=? AND digest=? AND NOT EXISTS(SELECT 1 FROM dh_text_versions WHERE user_id=? AND digest=?)").bind(owner,digest,owner,digest)
    ]);
    if(!saved.meta.changes)throw new AccessError("原文已有新版本，请重新读取。",409);
    return reply({id,revision:rev+1});
  }
  if(b.action==="delete"){
    const [deleted]=await db.batch([
      db.prepare("DELETE FROM dh_text_versions WHERE user_id=? AND text_id=? AND (SELECT MAX(revision) FROM dh_text_versions WHERE user_id=? AND text_id=?)=?").bind(owner,id,owner,id,rev),
      db.prepare("DELETE FROM dh_content WHERE user_id=? AND NOT EXISTS(SELECT 1 FROM dh_text_versions v WHERE v.user_id=dh_content.user_id AND v.digest=dh_content.digest)").bind(owner)]);
    if(!deleted.meta.changes)throw new AccessError("资料已更改，请重新读取。",409);
    return reply({deleted:true});
  }
  if(b.action==="removeRun"){
    const row=await db.prepare("DELETE FROM dh_analyses WHERE user_id=? AND id=? AND text_id=? AND revision=?").bind(owner,field(b.run,100,true),id,rev).run();
    if(!row.meta.changes)throw new AccessError("记录不存在。",404);
    return reply({deleted:true});
  }
  if(b.action==="statistics"){
    const doc=await version(owner,id,rev),lang=doc.metadata.language as Language;
    if(lang==="und")invalid("请确认文本语种后再统计。");
    if(typeof b.exclude!=="boolean"||!Array.isArray(b.custom)||b.custom.length>100)invalid("停用词配置无效。");
    const result=statistics(doc.body,lang,{exclude:b.exclude,custom:b.custom.map((w:unknown)=>field(w,80,true))});
    const note=field(b.note??"",3000);
    const accepted=b.keywords??result.keywords;
    const known=new Set(result.rows.map(row=>row.word));
    if(!Array.isArray(accepted)||accepted.length>100||accepted.some(word=>!known.has(word)))invalid("请从原文中选择关键词。");
    const run=crypto.randomUUID();
    await db.prepare("INSERT INTO dh_analyses VALUES(?,?,?,?,?,?,?)").bind(owner,run,id,rev,"statistics",JSON.stringify({...result,reviewedKeywords:b.keywords?accepted:null,note}),now).run();
    return reply({run});
  }
  invalid("未知操作。");
}catch(e){return fail(e,"保存或分析失败。");}}
