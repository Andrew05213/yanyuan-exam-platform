import {adoptEditions} from "../../../lib/humanities/adopt-editions";
import {suggestAssociations} from "../../../lib/library-center/suggestions";
import {identityForMaterial} from "../../literature/atlas/identity";
import {originalRecord,readOriginal,uploadOriginal} from "../../../lib/humanities/original-file";
import {loadGroundSources,groundSelection} from "../../../lib/grounded-question-sources";
import {domainEntity} from "../../literature/atlas/network";
import {version,saveAnalysis} from "../../../lib/humanities/store";
import {literaryAction} from "../../../lib/humanities/literary-action";
import {comparisonAction} from "../../../lib/humanities/comparison-action";
import {storage} from "../../../db/store";
import {humanitiesGraph} from "../../../lib/humanities/graph-source";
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
export async function GET(request:Request){try{
  const owner=principal(request).id,q=new URL(request.url).searchParams,db=storage();
  if(q.has("original"))return await readOriginal(owner,q.get("original")!);
  if(q.has("trainKind")){
    const selection=groundSelection({scope:"private",sources:[{kind:q.get("trainKind"),id:q.get("trainId"),version:q.get("trainVersion")}]});
    const chosen=(await loadGroundSources(request,owner,selection))[0];
    return reply({...chosen,excerpt:chosen.paragraphs[0].text.slice(0,200)});
  }
  if(q.has("note")){
    const note=await db.prepare("SELECT id,title,content,revision,locator,work_id AS workId,source_language AS language FROM entries WHERE user_id=? AND id=? AND folder='active'").bind(owner,q.get("note")).first<{id:string;title:string;content:string;revision:number;locator:string|null;workId:string|null;language:string|null}>();
    if(!note)throw new AccessError("笔记不可用。",404);
    const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(note.id));
    const id="note-text-"+Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,"0")).join("");
    const prior=await db.prepare("SELECT COALESCE(MAX(revision),0) AS revision FROM dh_text_versions WHERE user_id=? AND text_id=?").bind(owner,id).first<{revision:number}>();
    return reply({...note,textId:id,existingRevision:prior?.revision??0,domainEntity:note.workId?identityForMaterial(note.workId)?.id??"":""});
  }
  if(q.has("archive")){const dh=await humanitiesGraph(db,owner);const entity=q.get("entity");
    if(entity&&!domainEntity(entity))invalid("知识实体不存在。");
    const versions=new Set(dh.input.texts.filter(text=>text.domainEntity===entity).map(text=>JSON.stringify([text.id,text.revision])));
    const reports=entity?dh.input.analyses.filter(run=>run.documents.some(doc=>versions.has(JSON.stringify([doc.id,doc.revision])))):dh.input.analyses;
    return reply({reports,limited:dh.limited});}
  if(q.has("run")){
    const row=await db.prepare("SELECT * FROM dh_analyses WHERE user_id=? AND id=?").bind(owner,q.get("run")).first<{result:string}>();
    if(!row)throw new AccessError("记录不存在。",404);
    const result=JSON.parse(row.result);
    if(Array.isArray(result.documents)){
      for(const d of result.documents){
        const exists=await db.prepare("SELECT 1 FROM dh_text_versions WHERE user_id=? AND text_id=? AND revision=? AND digest=?").bind(owner,d.id,d.revision,d.digest).first();
        if(!exists)throw new AccessError("比较报告的来源版本已不可用。",404);
      }
    }
    return reply({...row,result});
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
  if(new URL(request.url).searchParams.get("mode")==="original")return reply(await uploadOriginal(owner,request));
  const raw=await readLimitedText(request,300000);
  let b;try{b=JSON.parse(raw);}catch{invalid("请求格式无效。");}
  if(!b||typeof b!=="object")invalid("请求格式无效。");
  if(b.action==="adoptEditions")return reply(await adoptEditions(owner,b));
  if(b.action==="suggest"){
    return reply(await suggestAssociations(db,owner,field(b.title,180),field(b.body,32000,true),field(b.filename??"",180),field(b.author??"",180)));
  }
  const id=field(b.id,100,true),rev=b.revision,now=new Date().toISOString();
  if(!Number.isSafeInteger(rev)||rev<0)invalid("版本无效。");
  if(["literaryPreview","literaryAI","literaryReview"].includes(b.action))return reply(await literaryAction(principal(request),id,rev,b));
  if(b.action==="comparisonSave")return reply(await comparisonAction(principal(request),id,rev,b));
  if(b.action==="save"){
    const body=field(b.body,32000,true),m=b.metadata;
    if(!m||!Object.hasOwn(languages,m.language)||!["paste","txt","docx","pdf"].includes(m.format))invalid("语言或格式无效。");
    const entity=field(m.domainEntity??"",200);
    if(entity&&!domainEntity(entity))invalid("知识实体不存在。");
    const fileId=field(m.fileId??"",100);
    const original=fileId?await originalRecord(owner,fileId):null;
    const noteIds=b.metadata.noteIds??[];
    if(!Array.isArray(noteIds)||noteIds.length>12||new Set(noteIds).size!==noteIds.length||noteIds.some(id=>typeof id!=="string"||!/^[a-zA-Z0-9_-]{1,100}$/.test(id)))invalid("关联笔记格式无效。");
    if(noteIds.length){
      const count=await db.prepare("SELECT count(*) AS n FROM entries WHERE user_id=? AND folder='active' AND id IN (SELECT value FROM json_each(?))").bind(owner,JSON.stringify(noteIds)).first<{n:number}>();
      if(count?.n!==noteIds.length)invalid("关联笔记已删除或不可访问。");
    }
    const metadata={noteIds,fileId:original?.id??"",filename:original?.filename??"",acquiredAt:original?.createdAt??"",domainEntity:entity,title:field(m.title,180,true),author:field(m.author,180),translator:field(m.translator??"",180),source:field(m.source,500,true),tags:field(m.tags,500),format:m.format,language:m.language==="und"?detectLanguage(body):m.language};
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
    const [,deleted]=await db.batch([
      db.prepare("DELETE FROM dh_analyses WHERE user_id=? AND kind='comparison' AND EXISTS(SELECT 1 FROM json_each(dh_analyses.result,'$.documents') j WHERE json_extract(j.value,'$.id')=?) AND (SELECT MAX(revision) FROM dh_text_versions WHERE user_id=? AND text_id=?)=?").bind(owner,id,owner,id,rev),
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
    const run=await saveAnalysis(owner,id,rev,"statistics",{...result,reviewedKeywords:b.keywords?accepted:null,note});
    return reply({run});
  }
  invalid("未知操作。");
}catch(e){return fail(e,"保存或分析失败。");}}
