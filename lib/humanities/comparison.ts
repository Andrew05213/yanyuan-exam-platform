import {isRecord,isList,isSafeInteger} from "../value-guards.ts";
import type {Finding,Citation} from "./interpretation.ts";
import {passages,statistics,type Language} from "./statistics.ts";

export type ComparisonMode="cross-language"|"translation-versions";
export type ComparisonDocument={
  id:string;revision:number;digest:string;
  metadata:{title:string;author:string;translator?:string;source:string;language:Language};
  body:string;
};
export type AlignmentInput={sourcePassage:string;firstPassage:string|null;secondPassage?:string|null};
type Span={text:string;start:number;end:number};
type ConfirmedItem=Pick<Finding,"kind"|"name"|"category"|"explanation"|"note"|"evidence">;
type ComparisonFindings={
  document:{id:string;revision:number;title:string};
  analysisId:string;
  createdAt:string;
  items:ConfirmedItem[];
};

export function isAlignment(value:unknown):value is AlignmentInput{
  return isRecord(value)&&typeof value.sourcePassage==="string"&&
    (value.firstPassage===null||typeof value.firstPassage==="string")&&
    (value.secondPassage==null||typeof value.secondPassage==="string");
}

// Check saved offsets against this exact document. Retain an item only when
// every citation resolves and reconstruct the chapter from the source itself.
export function confirmedComparisonItems(review:unknown,body:string):ConfirmedItem[]{
  const confirmed:ConfirmedItem[]=[];
  if(!isRecord(review)||!isList(review.items))return confirmed;
  const paragraphs=new Map(passages(body).map(p=>[p.id,p]));
  const citation=(entry:unknown):Citation|null=>{
    if(!isRecord(entry)||typeof entry.passage!=="string"||typeof entry.quote!=="string"||
      !entry.quote.trim()||!isSafeInteger(entry.start)||!isSafeInteger(entry.end))return null;
    const {passage,quote,start,end}=entry;
    const p=paragraphs.get(passage);
    if(!p||start<p.start||end>p.start+p.text.length||start>=end||body.slice(start,end)!==quote)return null;
    return {passage,chapter:p.chapter,quote,start,end};
  };
  for(const item of review.items){
    if(!isRecord(item)||item.status!=="confirmed"||(item.kind!=="imagery"&&item.kind!=="theme")||
      typeof item.name!=="string"||!item.name.trim()||typeof item.explanation!=="string"||!item.explanation.trim()||
      (item.category!=null&&typeof item.category!=="string")||(item.note!=null&&typeof item.note!=="string")||
      !isList(item.evidence)||!item.evidence.length||item.evidence.length>12)continue;
    const evidence=item.evidence.map(citation);
    if(!evidence.every(e=>e!==null))continue;
    confirmed.push({kind:item.kind,name:item.name,category:item.category??"",
      explanation:item.explanation,note:item.note??"",evidence});
    if(confirmed.length===20)break;
  }
  return confirmed;
}

function checked(value:unknown,max:number,label:string,required=true):string{
  if(typeof value!=="string"||value.length>max||(required&&!value.trim()))throw Error(label+"无效。");
  return value.trim();
}
function occurrences(body:string,phrase:string){
  const hits:Span[]=[];let from=0;
  while(from<=body.length){
    const start=body.indexOf(phrase,from);if(start<0)break;
    hits.push({text:phrase,start,end:start+phrase.length});
    if(hits.length===20)break;
    from=start+Math.max(1,phrase.length);
  }
  return {hits,truncated:hits.length===20&&body.indexOf(phrase,hits[hits.length-1].end)>=0};
}
function mergeSpans(items:Span[]):Span[]{
  const out:Span[]=[];
  for(const item of items){
    const last=out[out.length-1];
    if(last&&last.end===item.start){last.text+=item.text;last.end=item.end;}
    else out.push({...item});
  }
  return out;
}
export function tokenDiff(left:string,right:string,language:Exclude<Language,"und">){
  const segmenter=new Intl.Segmenter(language,{granularity:"word"});
  const tokenize=(text:string)=>Array.from(segmenter.segment(text),part=>({
    text:part.segment,start:part.index,end:part.index+part.segment.length,
    key:part.segment.normalize("NFKC").toLocaleLowerCase(language)
  }));
  const allLeft=tokenize(left),allRight=tokenize(right),limit=180;
  const a=allLeft.slice(0,limit),b=allRight.slice(0,limit),cols=b.length+1;
  const dp=new Uint16Array((a.length+1)*cols);
  for(let i=a.length-1;i>=0;i--)for(let j=b.length-1;j>=0;j--){
    dp[i*cols+j]=a[i].key===b[j].key?dp[(i+1)*cols+j+1]+1:Math.max(dp[(i+1)*cols+j],dp[i*cols+j+1]);
  }
  const removed:Span[]=[],added:Span[]=[];let i=0,j=0;
  while(i<a.length&&j<b.length){
    if(a[i].key===b[j].key){i++;j++;continue;}
    if(dp[(i+1)*cols+j]>=dp[i*cols+j+1]){
      removed.push({text:a[i].text,start:a[i].start,end:a[i].end});i++;
    }else{added.push({text:b[j].text,start:b[j].start,end:b[j].end});j++;}
  }
  while(i<a.length){removed.push({text:a[i].text,start:a[i].start,end:a[i].end});i++;}
  while(j<b.length){added.push({text:b[j].text,start:b[j].start,end:b[j].end});j++;}
  return {leftRemoved:mergeSpans(removed),rightAdded:mergeSpans(added),
    truncated:allLeft.length>limit||allRight.length>limit,
    comparedTokens:{left:a.length,right:b.length},algorithm:"word-lcs/1"};
}
function summarize(doc:ComparisonDocument){
  const language=doc.metadata.language;
  if(language==="und")throw Error("请先确认每份文本的语言。");
  const result=statistics(doc.body,language,{exclude:true,custom:[]});
  const rows=result.rows.slice(0,15).map(row=>({
    word:row.word,count:row.count,
    perThousand:result.total?Math.round(row.count*100000/result.total)/100:0,
    positions:row.hits.slice(0,8).map(hit=>({passage:hit.passage,start:hit.start,end:hit.end})),
    morePositions:row.hits.length>8
  }));
  const byWord=new Map(result.rows.map(row=>[row.word,row]));
  return {id:doc.id,revision:doc.revision,digest:doc.digest,title:doc.metadata.title,
    author:doc.metadata.author,translator:doc.metadata.translator??"",source:doc.metadata.source,language,
    languageLabel:({zh:"中文",ja:"日文",en:"英文",und:"待确认"} as const)[language],
    totalWords:result.total,paragraphCount:result.paragraphCount,algorithm:result.algorithm,
    topWords:rows,keywords:result.keywords.map(word=>({word,count:byWord.get(word)?.count??0}))};
}
export function buildComparison(input:{
  mode:ComparisonMode;workTitle:string;documents:ComparisonDocument[];
  alignments:AlignmentInput[];keywordMappings:unknown;note:string;
}){
  const {mode,documents}=input;
  if(!["cross-language","translation-versions"].includes(mode))throw Error("比较方式无效。");
  if(documents.length!==(mode==="cross-language"?2:3))throw Error("所选文本数量不正确。");
  if(new Set(documents.map(d=>d.id+"@"+d.revision)).size!==documents.length)throw Error("请勿重复选择同一文本版本。");
  if(documents.some(d=>!d.body.trim()||d.body.length>32000))throw Error("文本为空或超过长度限制。");
  const langs=documents.map(d=>{
    const lang=d.metadata.language;
    if(lang==="und")throw Error("请先确认每份文本的语言。");
    return lang;
  });
  if(mode==="cross-language"&&langs[0]===langs[1])throw Error("跨语言比较需要选择两种不同语言的文本。");
  if(mode==="translation-versions"&&(langs[0]===langs[1]||langs[1]!==langs[2])){
    throw Error("译本对照要求原文与译文语言不同，两个译本使用相同目标语言。");
  }
  const workTitle=checked(input.workTitle,180,"作品或比较主题");
  const note=checked(input.note??"",4000,"比较笔记",false);
  const sourceParts=passages(documents[0].body),firstParts=passages(documents[1].body);
  const secondParts=documents[2]?passages(documents[2].body):[];
  const sourceMap=new Map(sourceParts.map(p=>[p.id,p]));
  const firstMap=new Map(firstParts.map(p=>[p.id,p]));
  const secondMap=new Map(secondParts.map(p=>[p.id,p]));
  if(!Array.isArray(input.alignments)||input.alignments.length<1||input.alignments.length>60){
    throw Error("请提供 1—60 组段落对应关系。");
  }
  const seenSource=new Set<string>(),seenFirst=new Set<string>(),seenSecond=new Set<string>();
  const aligned=input.alignments.map((item,index)=>{
    const sourceId=checked(item?.sourcePassage,20,"原文段落");
    const firstId=item?.firstPassage===null?null:checked(item?.firstPassage,20,"第一份对照段落");
    const secondId=documents[2]?(item?.secondPassage===null?null:checked(item?.secondPassage,20,"第二份对照段落")):null;
    const source=sourceMap.get(sourceId),first=firstId?firstMap.get(firstId):undefined;
    const second=secondId?secondMap.get(secondId):undefined;
    if(!source||(firstId&&!first)||(secondId&&!second)){
      throw Error("第 "+(index+1)+" 组段落编号不存在。");
    }
    if(seenSource.has(sourceId)||(firstId&&seenFirst.has(firstId))||(secondId&&seenSecond.has(secondId))){
      throw Error("段落对应关系重复，请调整后再保存。");
    }
    seenSource.add(sourceId);if(firstId)seenFirst.add(firstId);if(secondId)seenSecond.add(secondId);
    return {
      source:{id:source.id,chapter:source.chapter,start:source.start,text:source.text},
      first:first?{id:first.id,chapter:first.chapter,start:first.start,text:first.text}:null,
      second:second?{id:second.id,chapter:second.chapter,start:second.start,text:second.text}:null,
      translationDiff:mode==="translation-versions"&&first&&second
        ?tokenDiff(first.text,second.text,langs[1]):null
    };
  });
  if(!isList(input.keywordMappings)||input.keywordMappings.length>12){
    throw Error("关键词对应关系最多 12 组。");
  }
  const leftDoc=documents[mode==="cross-language"?0:1];
  const rightDoc=documents[mode==="cross-language"?1:2];
  const keywordMappings=input.keywordMappings.map((item,index)=>{
    if(!isRecord(item))throw Error("关键词对应关系无效。");
    const left=checked(item?.left,80,"左侧词语"),right=checked(item?.right,80,"右侧词语");
    const leftMatches=occurrences(leftDoc.body,left),rightMatches=occurrences(rightDoc.body,right);
    if(!leftMatches.hits.length||!rightMatches.hits.length){
      throw Error("第 "+(index+1)+" 组对应词必须分别出现在两份原文中。");
    }
    return {left,right,note:checked(item?.note??"",300,"说明",false),
      leftDocument:{id:leftDoc.id,revision:leftDoc.revision},
      rightDocument:{id:rightDoc.id,revision:rightDoc.revision},
      leftOccurrences:leftMatches.hits,leftMoreOccurrences:leftMatches.truncated,
      rightOccurrences:rightMatches.hits,rightMoreOccurrences:rightMatches.truncated};
  });
  const alignmentLimit=sourceParts.length>60;
  const findings:ComparisonFindings[]=[];
  return {
    algorithm:"wachi-cross-language/1",mode,workTitle,createdAt:new Date().toISOString(),
    documents:documents.map(summarize),alignments:aligned,keywordMappings,note,findings,
    method:{
      frequency:"每份文本独立使用 passage-tfidf/1；每千词频率=词语次数÷该文本有效词次×1000；默认排除各语言常见虚词。",
      alignment:"段落对应由用户确认；初始顺序匹配不代表译文必然逐段对应。"+(alignmentLimit?"原文超过 60 段，本次只提供前 60 段的对应编辑。":""),
      translationDiff:mode==="translation-versions"
        ?"对两个译本使用 Intl.Segmenter 词语切分与 LCS；每段最多比较 180 个切分单元，超出时仅比较前 180 个。"
        :"不同语言的词频和关键词不能直接视为同义关系。",
      keywordMapping:"对应词由用户填写，系统只核实词语是否逐字出现在对应文本中，不自动认定二者完全等义。"
    },
    limitations:[
      "词频受文本长度、语种切分方式和停用词表影响，不应把不同语言的数值直接当作语言能力或文学价值排名。",
      "主题与意象只展示已有的个人确认分析；AI 候选不会自动变成已确认结论。",
      "段落对齐和关键词对应由使用者核对，自动初始匹配仅供修改。"
    ]
  };
}
