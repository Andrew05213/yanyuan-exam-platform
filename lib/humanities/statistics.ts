export const languages = {zh:"中文",ja:"日文",en:"英文",und:"待确认"};
export type Language = keyof typeof languages;
const stopwords = {
  en:"a an the is are was were to at by in for of and or but as that this it i with from on be its he she they his her",
  zh:"的 了 和 是 在 与 也 而 但 就 都 又 着 有 于 被 把 将 我 你 他 她 它",
  ja:"は が を に の と も へ で から まで です ます た て だ し いる する",
};
export function detectLanguage(text:string):Language {
  if (/[ぁ-ヿ]/u.test(text)) return "ja";
  const han = text.match(/\p{Script=Han}/gu)?.length ?? 0;
  const latin = text.match(/[a-z]/gi)?.length ?? 0;
  if (han && han * 3 >= latin) return "zh";
  // Latin script alone cannot distinguish English from other languages.
  if (/\b(the|and|is|are|of|in|to|my|with|was|were|she|he|we|this|that)\b/i.test(text)) return "en";
  return "und";
}
export function passages(text:string) {
  let chapter = "正文";
  return Array.from(text.matchAll(/[^\r\n]+/g)).filter(m=>m[0].trim()).map((m,i)=>{
    const body = m[0];
    if (/^\s*(?:第.{1,12}[章节章節回部]|chapter\s+[\divxlc]+\b|#{1,3}\s)/i.test(body)) chapter=body.trim().slice(0,100);
    return {id:"p"+(i+1),chapter,start:m.index!,text:body};
  });
}
export type Options={exclude:boolean;custom:string[]};
export function statistics(text:string,lang:Exclude<Language,"und">,options:Options) {
  const stops=new Set([...options.custom,...(options.exclude?stopwords[lang].split(" "):[])].map(w=>w.normalize("NFKC").toLowerCase()));
  const segmenter=new Intl.Segmenter(lang,{granularity:"word"});
  const paragraphs=passages(text);
  const words=new Map<string,{word:string;hits:{start:number;end:number;passage:string}[];paragraphs:Set<string>}>();
  let total=0;
  for(const p of paragraphs){
    for(const token of segmenter.segment(p.text)){
      if(!token.isWordLike)continue;
      const word=token.segment.normalize("NFKC").toLowerCase();
      if(stops.has(word))continue;
      const row=words.get(word)??{word,hits:[],paragraphs:new Set<string>()};
      row.hits.push({start:p.start+token.index,end:p.start+token.index+token.segment.length,passage:p.id});
      row.paragraphs.add(p.id); words.set(word,row); total++;
    }
  }
  const rows=Array.from(words.values(),r=>({word:r.word,count:r.hits.length,hits:r.hits,df:r.paragraphs.size,
    score:r.hits.length*Math.log((1+paragraphs.length)/(1+r.paragraphs.size))})).sort((a,b)=>b.count-a.count||(a.word<b.word?-1:1));
  return {algorithm:"passage-tfidf/1",language:lang,options,total,paragraphCount:paragraphs.length,rows,
    keywords:rows.filter(r=>r.score>0&&/\p{L}/u.test(r.word)).sort((a,b)=>b.score-a.score).slice(0,30).map(r=>r.word)};
}
