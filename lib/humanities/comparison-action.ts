import {storage} from "../../db/store";
import {AccessError,type Principal} from "../user-access";
import {version} from "./store";
import {buildComparison,type ComparisonDocument,type ComparisonMode,type AlignmentInput} from "./comparison";
import {passages} from "./statistics";

export async function comparisonAction(actor:Principal,id:string,revision:number,input:any){
  if(!Array.isArray(input.documents)||input.documents.length!==(input.mode==="cross-language"?2:3)){
    throw new AccessError("比较资料数量无效。",400);
  }
  const documents:ComparisonDocument[]=[];
  for(const ref of input.documents){
    if(!ref||typeof ref.id!=="string"||ref.id.length>100||
      !Number.isSafeInteger(ref.revision)||ref.revision<1){
      throw new AccessError("文本版本信息无效。",400);
    }
    const stored=await version(actor.id,ref.id,ref.revision);
    documents.push({...stored,id:ref.id} as ComparisonDocument);
  }
  if(documents[0].id!==id||documents[0].revision!==revision){
    throw new AccessError("报告必须保存到当前打开的原文版本。",409);
  }
  let result:any;
  try{
    result=buildComparison({
      mode:input.mode as ComparisonMode,workTitle:input.workTitle,documents,
      alignments:input.alignments as AlignmentInput[],keywordMappings:input.keywordMappings,note:input.note
    });
  }catch(error){
    throw new AccessError(error instanceof Error?error.message:"比较资料无效。",400);
  }
  const db=storage();
  for(const doc of documents){
    const row=await db.prepare("SELECT id,result,created_at FROM dh_analyses WHERE user_id=? AND text_id=? AND revision=? AND kind='literary-review' ORDER BY created_at DESC LIMIT 1")
      .bind(actor.id,doc.id,doc.revision)
      .first<{id:string;result:string;created_at:string}>();
    if(!row)continue;
    let parsed:any;try{parsed=JSON.parse(row.result);}catch{continue;}
    const paragraphs=new Map(passages(doc.body).map(p=>[p.id,p]));
    const items=Array.isArray(parsed.items)?parsed.items.filter((item:any)=>
      item.status==="confirmed"&&Array.isArray(item.evidence)&&item.evidence.length>0&&
      item.evidence.every((e:any)=>{
        const p=paragraphs.get(e.passage);
        return !!p&&typeof e.quote==="string"&&Number.isSafeInteger(e.start)&&
          Number.isSafeInteger(e.end)&&doc.body.slice(e.start,e.end)===e.quote&&
          e.start>=p.start&&e.end<=p.start+p.text.length;
      })
    ).slice(0,20):[];
    if(items.length){
      result.findings.push({
        document:{id:doc.id,revision:doc.revision,title:doc.metadata.title},
        analysisId:row.id,createdAt:row.created_at,
        items:items.map((item:any)=>({
          kind:item.kind,name:item.name,category:item.category,
          explanation:item.explanation,note:item.note,
          evidence:item.evidence.map((e:any)=>({
            passage:e.passage,chapter:e.chapter,quote:e.quote,start:e.start,end:e.end
          }))
        }))
      });
    }
  }
  // Persist only if every selected version still exists with the same digest.
  const run=crypto.randomUUID(),refs=JSON.stringify(documents.map(d=>({id:d.id,revision:d.revision,digest:d.digest})));
  const saved=await db.prepare("INSERT INTO dh_analyses SELECT ?,?,?,?,?,?,? WHERE NOT EXISTS(SELECT 1 FROM json_each(?) j WHERE NOT EXISTS(SELECT 1 FROM dh_text_versions v WHERE v.user_id=? AND v.text_id=json_extract(j.value,'$.id') AND v.revision=json_extract(j.value,'$.revision') AND v.digest=json_extract(j.value,'$.digest')))").bind(actor.id,run,id,revision,"comparison",JSON.stringify(result),new Date().toISOString(),refs,actor.id).run();
  if(!saved.meta.changes)throw new AccessError("比较资料版本已变化，请重新读取。",409);
  return {run};
}
