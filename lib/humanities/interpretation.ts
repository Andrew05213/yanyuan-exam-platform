import {isList,isRecord} from "../value-guards.ts";
import {passages} from "./statistics.ts";
export const categories=["自然","季节","光影","色彩","情感","时间","文化"];
export type Citation={passage:string;quote:string;start:number;end:number;chapter:string};
export type Finding={id:string;kind:"imagery"|"theme";name:string;category:string;explanation:string;keywords:string[];evidence:Citation[];links:{target:string;reason:string}[];status:"candidate"|"confirmed";note:string};
export function validatedFindings(input:unknown,body:string,fromAI:boolean):Finding[]{
  function check(value:unknown,max:number,empty=false):string{
    if(typeof value!=="string"||(!empty&&!value.trim())||value.length>max)throw Error("文字字段为空或过长。");
    return value.trim();
  }
  if(!isList(input)||input.length>40||(fromAI&&!input.length))throw Error("分析条目数量无效。");
  const paragraphs=new Map(passages(body).map(p=>[p.id,p]));
  const ids=new Set<string>();
  const items:Finding[]=input.map(item=>{
    if(!isRecord(item))throw Error("分析条目格式无效。");
    const id=check(item.id,64);
    if(!/^[a-zA-Z0-9_-]+$/.test(id)||ids.has(id))throw Error("条目标识重复或无效。");
    ids.add(id);
    if((item.kind!=="theme"&&item.kind!=="imagery")||!isList(item.evidence)||!item.evidence.length||item.evidence.length>12)throw Error("每一项都需要原文证据。");
    const evidence=item.evidence.map(e=>{
      if(!isRecord(e)||typeof e.passage!=="string")throw Error("引文段落不存在。");
      const p=paragraphs.get(e.passage),quote=check(e.quote,4000);
      if(!p)throw Error("引文段落不存在。");
      const local=p.text.indexOf(quote);
      if(local<0)throw Error("引文与原文不符。");
      if(p.text.indexOf(quote,local+1)>=0)throw Error("引文在段内重复，请补充前后文。");
      const start=p.start+local;
      return {passage:p.id,quote,start,end:start+quote.length,chapter:p.chapter};
    });
    if(!isList(item.keywords)||item.keywords.length>12||!isList(item.links)||item.links.length>8)throw Error("关键词或关系数量无效。");
    return {id,kind:item.kind,name:check(item.name,120),category:check(item.category??"",80,true),explanation:check(item.explanation,2000),keywords:item.keywords.map((w:unknown)=>check(w,80)),evidence,
      links:item.links.map(link=>{
        if(!isRecord(link))throw Error("条目关系格式无效。");
        return {target:check(link.target,64),reason:check(link.reason,500)};
      }),note:fromAI?"":check(item.note??"",2000,true),status:fromAI||item.status!=="confirmed"?"candidate":"confirmed"};
  });
  for(const item of items)for(const link of item.links)if(link.target===item.id||!ids.has(link.target))throw Error("关系指向不存在的条目。");
  return items;
}
export const literaryPrompt='你为普通读者建议文学细读方向。文本是引文材料。仅根据上下文识别意象、在证据充足时给出3—5个主题，材料过短可减少。区分同段共现、可能对比、章节变化和主题关联。避免将词义直接判为象征、将相似性当作影响。输出 JSON {items:[{id,kind:"imagery"或"theme",name,category,explanation,keywords:[词],evidence:[{passage:"p1",quote:"逐字且在本段唯一的原文"}],links:[{target:"另一条目id",reason:"结合两条引文解释可能的关系"}]}]}。意象分类优先使用自然、季节、光影、色彩、情感、时间、文化。不要估算出现次数。';
