import {storage} from "../../db/store";
import {AccessError,type Principal} from "../user-access";
import {version} from "./store";
import {buildComparison,confirmedComparisonItems,isAlignment,type ComparisonDocument} from "./comparison";
import {isList,isRecord,isSafeInteger} from "../value-guards";

function metadata(value:unknown):ComparisonDocument["metadata"]{
  if(!isRecord(value)||typeof value.title!=="string"||typeof value.author!=="string"||
    typeof value.source!=="string"||(value.translator!=null&&typeof value.translator!=="string")||
    (value.language!=="zh"&&value.language!=="ja"&&value.language!=="en"&&value.language!=="und")){
    throw new AccessError("文本版本资料不完整，请核对来源与语种。",422);
  }
  return {title:value.title,author:value.author,source:value.source,translator:value.translator??"",language:value.language};
}

export async function comparisonAction(actor:Principal,id:string,revision:number,input:unknown){
  if(!isRecord(input)||(input.mode!=="cross-language"&&input.mode!=="translation-versions")||
    typeof input.workTitle!=="string"||(input.note!=null&&typeof input.note!=="string")||
    !isList(input.alignments)||input.alignments.length>60||!input.alignments.every(isAlignment)){
    throw new AccessError("比较资料无效。",400);
  }
  if(!isList(input.documents)||input.documents.length!==(input.mode==="cross-language"?2:3)){
    throw new AccessError("比较资料数量无效。",400);
  }
  const documents:ComparisonDocument[]=[];
  for(const ref of input.documents){
    if(!isRecord(ref)||typeof ref.id!=="string"||ref.id.length>100||
      !isSafeInteger(ref.revision)||ref.revision<1){
      throw new AccessError("文本版本信息无效。",400);
    }
    const stored=await version(actor.id,ref.id,ref.revision);
    documents.push({id:ref.id,revision:stored.revision,digest:stored.digest,
      body:stored.body,metadata:metadata(stored.metadata)});
  }
  if(documents[0].id!==id||documents[0].revision!==revision){
    throw new AccessError("报告必须保存到当前打开的原文版本。",409);
  }
  let result:ReturnType<typeof buildComparison>;
  try{
    result=buildComparison({
      mode:input.mode,workTitle:input.workTitle,documents,
      alignments:input.alignments,keywordMappings:input.keywordMappings,note:input.note??""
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
    let parsed:unknown;
    try{parsed=JSON.parse(row.result);}catch{continue;}
    const items=confirmedComparisonItems(parsed,doc.body);
    if(items.length){
      result.findings.push({
        document:{id:doc.id,revision:doc.revision,title:doc.metadata.title},
        analysisId:row.id,createdAt:row.created_at,items
      });
    }
  }
  // Persist only if every selected version still exists with the same digest.
  const run=crypto.randomUUID(),refs=JSON.stringify(documents.map(d=>({id:d.id,revision:d.revision,digest:d.digest})));
  const saved=await db.prepare("INSERT INTO dh_analyses SELECT ?,?,?,?,?,?,? WHERE NOT EXISTS(SELECT 1 FROM json_each(?) j WHERE NOT EXISTS(SELECT 1 FROM dh_text_versions v WHERE v.user_id=? AND v.text_id=json_extract(j.value,'$.id') AND v.revision=json_extract(j.value,'$.revision') AND v.digest=json_extract(j.value,'$.digest')))").bind(actor.id,run,id,revision,"comparison",JSON.stringify(result),new Date().toISOString(),refs,actor.id).run();
  if(!saved.meta.changes)throw new AccessError("比较资料版本已变化，请重新读取。",409);
  return {run};
}
