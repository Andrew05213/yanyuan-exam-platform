"use client";
import {researchRequest} from "@/lib/research-session";
import {useEffect,useId,useRef,useState} from "react";
import type {MouseEvent,ReactNode} from "react";
import {entryArticles,featureArticle,featureTitle,passageParts} from "./star-articles";
import type {Passage} from "./star-articles";
import type {Entity,Relation,Source} from "./network";
import {entityHref,readerHref} from "./identity";
import "./star-map.css";
import {EditionLinks,PathReview,RelationEvidence} from "./relation-view";

type Edge=Relation & {fromLanguage?:string;left:Entity;right:Entity;citation:Source};
type Cluster={id:string;name:string;count:number};
type Bridge={left:string;right:string;edge:Edge};
type ArticleSources=Record<string,Source>;
type Overview={exchangeTotal:number;exchangeTypes:string[];selection?:{authors:number;creditedWorks:number};articleSources?:ArticleSources;nodeCount:number;edgeCount:number;clusters:Cluster[];kinds:string[];types:string[];bridges:Bridge[];galaxyBridges?:Bridge[]};
type Slice={articleSources?:ArticleSources;nodes?:Entity[];edges?:Edge[];focus?:Entity;total:number};
type Star={id:string;name:string;hint:string;size?:2|3};
type Line={from:string;to:string;record:Edge};
const anchors=new Map<string,2|3>([
 ["author:tagore",3],["author:kawabata",3],["author:shakespeare",3],["author:lu-xun",3],
 ["author:garcia-marquez",3],["author:yeats",2],["author:soseki",2],["author:hugo",2],["author:kafka",2],
]);
// Fixed positions keep the same sectors in place when bibliographic counts change.
const sectors=new Map<string,readonly [number,number,2|3]>([
 ["en",[21,145,3]],["fr",[40,92,2]],["de",[59,78,2]],["es",[11,275,3]],
 ["bn",[43,243,2]],["zh",[70,268,3]],["ja",[87,156,3]],["ar",[44,362,2]],
 ["he",[15,417,2]],["jrb",[29,475,2]],["grc",[64,385,2]],["sa",[83,381,2]],["pi",[87,481,2]],
]);
const sectorNames=new Map([["grc","古希腊语"],["jrb","犹太阿拉伯语"]]);
const sectorName=(cluster:Cluster)=>sectorNames.get(cluster.id)??cluster.name;
const specks=Array.from({length:122},(_,i)=>({
 x:(i*193+19)%1000,y:(i*137+71)%500,r:i%13===0?1.35:.62,o:(i%8+3)/16,
}));
const nodeStar=(n:Entity):Star=>({id:n.id,name:n.name,hint:n.kind,size:anchors.get(n.id)});
function useDomain<T>(query:string){
 const [state,set]=useState<{query:string;data?:T;error?:boolean}>({query:""});
 useEffect(()=>{
  if(!query)return;
  const controller=new AbortController();
  researchRequest("/api/literature/domain?"+query,{signal:controller.signal}).then(async r=>{
   if(!r.ok)throw Error();return r.json() as Promise<T>;
  }).then(data=>{if(!controller.signal.aborted)set({query,data});})
  .catch(()=>{if(!controller.signal.aborted)set({query,error:true});});
  return ()=>controller.abort();
 },[query]);
 return state.query===query?state:{query};
}
function evidenceLabel(e:Edge){
 if(e.source==="song-offerings"&&e.type==="翻译")return "作者自译";
 return e.type==="主题对读"?"编者主题对读":e.type;
}
function Diagram({stars,lines,mode,selected,select,showEvidence}:{
 stars:Star[];lines:Line[];mode:string;selected:string;select:(id:string)=>void;showEvidence:(index:number)=>void;
}){
 const spaceId=useId();
 const compact=mode==="path",local=mode==="local",overview=mode==="overview";
 const rows=Math.ceil(stars.length/3);
 const height=overview?530:compact?stars.length*92+68:local?Math.max(350,Math.ceil((stars.length-1)/2)*84+68):rows*100+58;
 const points=new Map(stars.map((s,i)=>{
  if(overview){const [x,y]=sectors.get(s.id)!;return [s.id,{x,y}];}
  if(compact)return [s.id,{x:50+(i%2?13:-13),y:62+i*92}];
  if(local)return [s.id,i===0?{x:50,y:height/2}:{x:i%2?18:82,y:60+Math.floor((i-1)/2)*84}];
  return [s.id,{x:[17,50,83][i%3],y:55+Math.floor(i/3)*100+(i%3===1?15:0)}];
 }));
 return <div className={"star-diagram "+(compact?"star-path":"")} style={{height}} aria-label="可探索的二维星图">
  <svg className="galaxy-background" viewBox="0 0 1000 500" preserveAspectRatio="none" aria-hidden="true">
   {specks.map(({x,y,r,o},i)=><circle key={i} cx={x} cy={y} r={r} opacity={o}/>)}
  </svg>
  <svg className="galaxy-routes" width="100%" height="100%" aria-label="文献航线">
   <defs><marker id={spaceId} markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
    <path d="M0 0 L7 3.5 L0 7 Z" fill="currentColor"/>
   </marker></defs>
   {lines.map(({from,to,record},i)=>{
    const a=points.get(from),b=points.get(to);
    if(!a||!b)return null;
    const coords={x1:a.x+"%",y1:a.y,x2:b.x+"%",y2:b.y};
    const lineId=spaceId+"-route-"+i;
    return <g key={[from,to,record.source,i].join("|")} role="button" tabIndex={0}
     aria-label={record.left.name+" · "+evidenceLabel(record)+" · "+record.right.name}
     className={record.type==="主题对读"?"editorial-route":undefined}
     onClick={()=>showEvidence(i)} onKeyDown={e=>{
      if(e.key==="Enter"||e.key===" "){e.preventDefault();showEvidence(i);}
     }}>
     <defs><line id={lineId} {...coords}/></defs>
     <use href={"#"+lineId} className="galaxy-route" markerEnd={"url(#"+spaceId+")"}/>
     <use href={"#"+lineId} className="galaxy-route-hit" aria-hidden="true"/>
    </g>;
   })}
  </svg>
  {stars.map(s=>{
   const p=points.get(s.id)!;
   return <button className="star-point" key={s.id} style={{left:p.x+"%",top:p.y}} onClick={()=>select(s.id)}
    data-size={s.size??1} aria-pressed={overview?s.id===selected:undefined} aria-current={local&&s.id===selected?"true":undefined} title={s.name}>
    <i aria-hidden="true"/><strong>{s.name}</strong><span>{s.hint}</span>
   </button>;
  })}
 </div>;
}
type Position={mode:"overview"|"cluster"|"search"|"local"|"path"|"exchange";lang:string;term:string;kind:string;type:string;id:string;target:string;page:number};
const home:Position={mode:"overview",lang:"",term:"",kind:"",type:"",id:"",target:"",page:0};
const params=new Map<keyof Position,string>([
 ["mode","starView"],["id","star"],["target","starTo"],["lang","starLang"],["term","starQuery"],
 ["kind","starKind"],["type","starType"],["page","starPage"],
]);
function readPosition():Position{
 const q=new URLSearchParams(location.search);
 const id=q.get("star")??"",target=q.get("starTo")??"",view=q.get("starView");
 const mode=id?target?"path":"local":view==="search"||view==="cluster"||view==="exchange"?view:"overview";
 return {mode,id,target,lang:q.get("starLang")??"",term:q.get("starQuery")??"",kind:q.get("starKind")??"",
  type:q.get("starType")??"",page:Math.max(0,parseInt(q.get("starPage")??"",10)||0)};
}
function href(position:Position){
 const q=new URLSearchParams(typeof window==="undefined"?"":location.search);
 for(const [key,param] of params){
  const value=position[key];
  if(value!==home[key]&&(key!=="mode"||value==="search"||value==="cluster"||value==="exchange"))q.set(param,String(value));
  else q.delete(param);
 }
 const search=q.toString();
 return "/literature"+(search?"?"+search:"")+"#stars";
}
const nodePosition=(id:string):Position=>({...home,mode:"local",id});
const pathPosition=(id:string,target:string):Position=>({...home,mode:"path",id,target});
const suggestedRoutes=[
 ["泰戈尔 · 英语选译本 · 叶芝","author:tagore","author:yeats"],
 ["从川端康成追读《长恨歌》","author:kawabata","work:everlasting-sorrow"],
 ["《九云梦》 · 双人俄译","work:gim-manjung:nine-cloud-dream","translation:located:ltikorea:414250"],
 ["鲁迅《故乡》 · 佐藤春夫日译","work:lu-xun-home","translation:aozora:59433"],
 ["冈仓觉三《茶之书》 · 村冈博日译","work:book-of-tea","translation:aozora:1276"],
 ["爱伦·坡《金甲虫》 · 佐佐木直次郎日译","work:poe-gold-bug","translation:aozora:2525"],
 ["莫泊桑《项链》 · 法语至日语","work:aozora-43555","translation:aozora:43555"],
 ["托马斯·曼《死于威尼斯》 · 德语至日语","work:aozora-55891","translation:aozora:55891"],
] as const;
const opposite=(e:Edge,id:string)=>e.from===id?e.right:e.left;

function ArticleText({passages,sources,link}:{
 passages:Passage[];sources?:ArticleSources;link:(id:string,label:string)=>ReactNode;
}){
 return <>{passages.map((passage,index)=><div className="star-passage" key={index}>
  <p>{passageParts(passage).map((part,i)=>typeof part==="string"?part:<span key={i}>{link(part.id,part.label)}</span>)}</p>
  {sources&&passage.sources.length>0&&<ul className="star-passage-sources" aria-label="本段出处">
   {passage.sources.map(id=>{
    const source=sources[id];
    return source&&<li key={id}><a href={source.url} title={source.locator}>{source.publisher} · {source.title}</a></li>;
   })}
  </ul>}
 </div>)}</>;
}

function EvidenceBody({edge}:{edge:Edge}){
 return <div className="star-citation"><RelationEvidence edge={edge}/></div>
}

export function StarMap(){
 const [position,setPosition]=useState<Position>(()=>typeof window==="undefined"?home:readPosition());
 const [depth,setDepth]=useState<number>(()=>typeof window==="undefined"?0:history.state?.literaryDepth??0);
 const [list,setList]=useState<boolean>(()=>{
  if(typeof window==="undefined")return true;
  const saved=history.state?.literaryList;
  return typeof saved==="boolean"?saved:matchMedia("(max-width: 700px), (prefers-reduced-motion: reduce)").matches;
 });
 const [sector,selectSector]=useState<string>(()=>typeof window==="undefined"?"":history.state?.literarySector??"");
 const [selectedEvidence,selectEvidence]=useState(-1);
 const [start,pin]=useState<Entity|null>(null);
 const [books,showBooks]=useState(false);
 const [bookPage,setBookPage]=useState(0);
 const evidencePrefix=useId();
 const heading=useRef<HTMLHeadingElement>(null);
 const galacticMap=useRef<HTMLDivElement>(null);
 const focusAfterLoad=useRef(false);
 const scrollAfterLoad=useRef<number|null>(null);
 const {mode,lang,term,kind,type,id,target,page}=position;
 useEffect(()=>{
  scrollAfterLoad.current=history.state?.literaryScroll??null;
  const previousRestoration=history.scrollRestoration;
  history.scrollRestoration="manual";
  function restore(){
   focusAfterLoad.current=false;
   scrollAfterLoad.current=history.state?.literaryScroll??null;
   setPosition(readPosition());setDepth(history.state?.literaryDepth??0);
   if(typeof history.state?.literaryList==="boolean")setList(history.state.literaryList);
   selectSector(history.state?.literarySector??"");selectEvidence(-1);showBooks(false);setBookPage(0);
  }
  window.addEventListener("popstate",restore);
  return ()=>{
   history.scrollRestoration=previousRestoration;
   window.removeEventListener("popstate",restore);
  };
 },[]);
 function navigate(next:Position,replace=false,focusHeading=false){
  const url=href(next);
  const nextDepth=depth+Number(!replace);
  if(url!==(location.pathname+location.search+location.hash)){
   const state={...history.state,literaryDepth:nextDepth,literarySector:next.mode==="overview"?sector:""};
   if(replace)history.replaceState(state,"",url);
   else {
    history.replaceState({...history.state,literaryScroll:window.scrollY},"");
    history.pushState({...state,literaryScroll:null},"",url);
   }
   setDepth(nextDepth);
   focusAfterLoad.current=focusHeading;
  }
  setPosition(next);
  selectEvidence(-1);
  if(next.id!==id||next.mode!==mode){showBooks(false);setBookPage(0);}
 }
 function follow(event:MouseEvent<HTMLAnchorElement>,next:Position){
  if(event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
  event.preventDefault();
  navigate(next,false,true);
 }
 function link(nodeId:string,label:string){
  const next=nodePosition(nodeId);
  return <a href={href(next)} onClick={e=>follow(e,next)}>{label}</a>;
 }
 const overview=useDomain<Overview>("stars=overview");
 const query=new URLSearchParams({stars:mode,lang,q:term,kind,type,id,target,page:String(page)});
 const slice=useDomain<Slice>(mode==="overview"?"":query.toString());
 const bookSlice=useDomain<Slice>(books?new URLSearchParams({stars:"evidence",id,page:String(bookPage)}).toString():"");
 const data=slice.data,edges=data?.edges??[],all=overview.data;
 const focus=data?.focus;
 const exchange=mode==="exchange";
 const browsing=mode==="cluster"||mode==="search";
 const cluster=all?.clusters.find(c=>c.id===lang);
 const visibleBridges=(all?.galaxyBridges??all?.bridges??[]).filter(b=>b.left===sector||b.right===sector);
 const selectedSector=mode==="overview"?all?.clusters.find(c=>c.id===sector):undefined;
 const ready=mode==="overview"?!!all:!!data||!!slice.error;
 useEffect(()=>{
  if(!ready)return;
  if(focusAfterLoad.current){
   focusAfterLoad.current=false;
   heading.current?.focus();
  }
  if(scrollAfterLoad.current===null)return;
  // The browser may finish anchor navigation after the article has rendered.
  let frame=requestAnimationFrame(()=>{
   frame=requestAnimationFrame(()=>{
    if(scrollAfterLoad.current!==null)window.scrollTo({top:scrollAfterLoad.current,behavior:"instant"});
    scrollAfterLoad.current=null;
   });
  });
  return ()=>cancelAnimationFrame(frame);
 },[ready,id,mode]);
 function setSector(value:string){
  selectSector(value);selectEvidence(-1);
  history.replaceState({...history.state,literarySector:value},"");
 }
 function openGroup(value:string){navigate({...home,mode:"cluster",lang:value},false,true);}
 function revealEvidence(index:number){
  selectEvidence(index);
  requestAnimationFrame(()=>document.getElementById(evidencePrefix+index)?.focus());
 }
 let stars:Star[]=[],lines:Line[]=[];
 if(mode==="overview"&&all){
  stars=all.clusters.filter(c=>sectors.has(c.id)).map(c=>({id:c.id,name:sectorName(c),hint:c.count+" 颗星",size:sectors.get(c.id)![2]}));
  lines=visibleBridges.map(b=>({from:b.left,to:b.right,record:b.edge}));
 }else if(browsing){stars=(data?.nodes??[]).map(nodeStar);}
 else if(focus){
  const ordered=new Map([[focus.id,focus]]);
  for(const e of edges){ordered.set(e.from,e.left);ordered.set(e.to,e.right);}
  stars=[...ordered.values()].map(nodeStar);lines=edges.map(record=>({from:record.from,to:record.to,record}));
 }
 const records=mode==="overview"? (list?(all?.bridges??[]):visibleBridges).map(b=>b.edge):edges;
 const neighborhood=mode==="local"&&focus?[...new Map(edges.map(e=>{
  const n=opposite(e,focus.id);
  return [n.id,n] as const;
 })).values()]:[];
 const article=focus&&mode==="local"?entryArticles[focus.id]:undefined;
 function routeLinks(routes:typeof suggestedRoutes[number][]){
  return routes.map(([name,a,b])=><a key={a} href={href(pathPosition(a,b))} onClick={e=>follow(e,pathPosition(a,b))}>{name}</a>);
 }
 function toggleDiagram(){
  const reveal=list;
  setList(!list);
  history.replaceState({...history.state,literaryList:!list},"");
  if(reveal&&matchMedia("(max-width: 700px)").matches){
   requestAnimationFrame(()=>galacticMap.current?.scrollIntoView({block:"start"}));
  }
 }
 const diagram=!list&&stars.length>0&&<div ref={galacticMap} className="star-chart" role="complementary" aria-label={focus?focus.name+"星图":"语种全景星图"}>
  <Diagram mode={mode} stars={stars} lines={lines} selected={mode==="overview"?sector:id} showEvidence={revealEvidence}
   select={mode==="overview"?setSector:value=>navigate(nodePosition(value),false,true)}/>
  {selectedSector&&<div className="galaxy-selection">
   <button onClick={()=>openGroup(selectedSector.id)}>进入{sectorName(selectedSector)}星区</button>
   {visibleBridges.length>0&&<span>{visibleBridges.length} 条可查出处的航线</span>}
  </div>}
 </div>;
 return <section className="literary-atlas star-atlas" aria-label="文学知识星图">
  <header className="atlas-heading"><div><h2>文学银河图</h2>{all&&<p>{all.selection&&<>{all.selection.authors} 位入选作家 · {all.selection.creditedWorks} 部有署名原作<br/></>}{all.nodeCount} 颗星 · {all.edgeCount} 条可查出处的关系</p>}</div>
   {!exchange&&<button aria-pressed={!list} onClick={toggleDiagram}>{list?"显示星图":"收起星图"}</button>}</header>
  <div className="star-toolbar">
   <div className="star-actions">
    <button onClick={()=>navigate(home,false,true)}>全景</button>
    <button data-star-exchange aria-pressed={exchange} onClick={()=>navigate({...home,mode:"exchange"},false,true)}>中日文学{all?.exchangeTotal?" · "+all.exchangeTotal:""}</button>
    {depth>0&&<button onClick={()=>history.back()}>返回上一步</button>}
   </div>
   {exchange?<div className="star-exchange-filters">
    <label>查作品、作者或出处<input type="search" data-exchange-query value={term} maxLength={160}
      placeholder="例如 草枕、鲁迅" onChange={e=>navigate({...position,term:e.target.value,page:0},true)}/></label>
    <label>记录方向<select data-exchange-language value={lang} onChange={e=>navigate({...position,lang:e.target.value,page:0},true)}>
     <option value="">双向</option><option value="ja">日文 → 中文</option><option value="zh">中文 → 日文</option>
    </select></label>
    <label>关系类型<select data-exchange-type value={type} onChange={e=>navigate({...position,type:e.target.value,page:0},true)}>
      <option value="">全部关系</option>{all?.exchangeTypes?.map(t=><option key={t}>{t}</option>)}
    </select></label>
    {(term||type||lang)&&<button onClick={()=>navigate({...home,mode:"exchange"},true)}>清除条件</button>}
   </div>:<>
   <label className="star-search">搜索名称或多语别名<input type="search" maxLength={160} value={term} onChange={e=>navigate({...home,mode:"search",lang,kind,term:e.target.value},browsing)}/></label>
   <details className="star-filter"><summary>筛选</summary><div className="star-controls">
    <label>语种群落<select value={lang} onChange={e=>navigate({...home,mode:"search",term,kind,lang:e.target.value},browsing)}><option value="">所有群落</option>{all?.clusters.map(c=><option value={c.id} key={c.id}>{sectorName(c)}（{c.count}）</option>)}</select></label>
    <label>实体类型<select value={kind} onChange={e=>navigate({...home,mode:"search",lang,term,kind:e.target.value},browsing)}><option value="">全部类型</option>{all?.kinds.map(k=><option key={k}>{k}</option>)}</select></label>
    {(mode==="path"||mode==="local")&&<label>关系类型<select value={type} onChange={e=>navigate({...position,type:e.target.value,page:0},true)}><option value="">全部关系</option>{all?.types.map(t=><option key={t}>{t}</option>)}</select></label>}
   </div></details></>}
  </div>
  {start&&<p role="status">路径起点：{start.name}。搜索并打开终点后连接。 <button onClick={()=>pin(null)}>清除起点</button></p>}
  <h3 tabIndex={-1} id="star-feature-title" ref={heading}>{exchange?"中日文学往来":mode==="overview"?featureTitle:mode==="path"?"连续阅读路径":mode==="local"?focus?.name??"词条":cluster?sectorName(cluster):"搜索结果"}</h3>
  {(overview.error||slice.error)&&<p role="alert">星图未能读取此条目。<a href="/literature#relations">打开文学关系与书目</a></p>}
  {!ready&&!overview.error&&<p role="status">正在读取星图…</p>}
  {exchange&&<div className="star-exchange-intro">
    <p>箭头沿文献记录的方向。例如“译自”从译本指向原作，“引用”从引文所在篇章指向出处。人物阅读、用典和共同入选都不能单独证明文学影响。</p>
    {data&&<strong role="status" data-exchange-total>找到 {data.total} 条直接关系</strong>}
  </div>}
  {mode==="overview"&&<div className="star-reading-layout">
   <article aria-labelledby="star-feature-title" className="star-article">
    <nav className="star-section-links" aria-label="文章目录">
     {featureArticle.filter(section=>section.title).map(section=><button key={section.id}
      onClick={()=>document.getElementById("star-article-"+section.id)?.focus()}>{section.title}</button>)}
    </nav>
    {featureArticle.map(section=><section key={section.id} id={"star-article-"+section.id} tabIndex={-1}>
     {section.title&&<h4>{section.title}</h4>}
     <ArticleText passages={section.paragraphs} sources={all?.articleSources} link={link}/>
    </section>)}
   </article>
   {diagram}
  </div>}
  {focus&&mode==="local"&&<div className="star-reading-layout">
   <article aria-label={focus.name+"正文"} className="star-article">
    <p className="star-meta">{focus.kind}{focus.referenceOnly&&" · 延伸参照"}{focus.genre&&" · "+focus.genre}{focus.alias&&" · "+focus.alias}</p>
    <EditionLinks ids={[focus.id]}/>
    {article&&<ArticleText passages={article} sources={data?.articleSources} link={link}/>}
    {neighborhood.length>0&&<details open={article?undefined:true} className="star-neighbors">
     <summary>相关词条</summary>
     <ul>{neighborhood.map(n=><li key={n.id}>{link(n.id,n.name)} <small>{n.kind}</small></li>)}</ul>
    </details>}
    <div className="star-routes">
     <a href={entityHref(focus.id)}>查看完整关系与书目</a>
     {focus.workId&&<a href={readerHref(focus.workId)}>打开作品研习</a>}
     <button onClick={()=>{pin(focus);navigate({...home,mode:"search"});}}>设为路径起点</button>
     {start&&start.id!==id&&<button onClick={()=>{navigate(pathPosition(start.id,id),false,true);pin(null);}}>连接到此处</button>}
    </div>
   </article>
   {diagram}
  </div>}
  {mode==="path"&&edges.length>0&&<p className="star-itinerary">{stars.map((s,i)=><span key={s.id}>{i>0&&" › "}{link(s.id,s.name)}</span>)}</p>}
  {mode==="path"&&edges.length>0&&<PathReview start={id} end={target} edges={edges}/>}
  {(mode==="path"||browsing)&&diagram}
  {list&&mode==="overview"&&<ul className="star-list">{all?.clusters.map(c=><li key={c.id}><button onClick={()=>openGroup(c.id)}>{sectorName(c)} <small>{c.count} 颗星</small></button></li>)}</ul>}
  {list&&browsing&&<ul className="star-list">{stars.map(s=><li key={s.id}>{link(s.id,s.name)} <small>{s.hint}</small></li>)}</ul>}
  {data&&data.total===0&&<p role="status">{mode==="path"?"六步内没有符合条件的文献路径。":"当前条件下没有记录。"}</p>}
  {data&&(browsing||mode==="local"||exchange)&&(page>0||data.total>12)&&<nav aria-label="星图分页">
   <button disabled={!page} onClick={()=>navigate({...position,page:page-1},true)}>上一页</button> {page+1} / {Math.ceil(data.total/12)} <button disabled={(page+1)*12>=data.total} onClick={()=>navigate({...position,page:page+1},true)}>下一页</button>
  </nav>}
  {records.length>0&&<section className="star-evidence" data-exchange-results={exchange||undefined}><h4>关系与出处</h4>{records.map((e,i)=><details key={[id,e.from,e.to,e.type,e.source].join("|")} open={i===selectedEvidence||undefined}>
   <summary id={evidencePrefix+i}>
    {exchange&&<span className="star-exchange-direction">{e.fromLanguage==="ja"?"日 → 中":"中 → 日"}</span>}
    {e.left.name} — {evidenceLabel(e)} → {e.right.name}
    {exchange&&<small className="star-exchange-source">{e.citation.publisher} · {e.citation.title}</small>}
   </summary>
   <EvidenceBody edge={e}/>
   <p className="star-routes">{e.from!==id&&link(e.from,e.left.name)}{e.to!==id&&link(e.to,e.right.name)}
    {exchange&&<a data-exchange-path href={href(pathPosition(e.from,e.to))} onClick={event=>follow(event,pathPosition(e.from,e.to))}>查看星图路径</a>}</p>
  </details>)}</section>}
  {mode==="local"&&focus&&<details className="star-book-evidence" onToggle={e=>showBooks(e.currentTarget.open)} key={id}>
   <summary>版本与书目证据</summary>
   {bookSlice.error&&<p role="alert">书目未能读取。</p>}
   {books&&!bookSlice.data&&!bookSlice.error&&<p role="status">正在读取书目…</p>}
   {bookSlice.data?.total===0&&<p>此词条没有单列的版本记录。<a href={entityHref(focus.id)}>查看完整关系与书目</a></p>}
   {bookSlice.data?.edges?.map(e=><details key={[e.from,e.to,e.type,e.source].join("|")} className="star-evidence"><summary>{e.left.name} — {e.type} → {e.right.name}</summary><EvidenceBody edge={e}/></details>)}
   {bookSlice.data&&bookSlice.data.total>12&&<nav aria-label="书目分页">
    <button disabled={!bookPage} onClick={()=>setBookPage(bookPage-1)}>上一页</button> {bookPage+1} / {Math.ceil(bookSlice.data.total/12)} <button disabled={(bookPage+1)*12>=bookSlice.data.total} onClick={()=>setBookPage(bookPage+1)}>下一页</button>
   </nav>}
  </details>}
  {mode==="overview"&&<footer className="star-routes">
   {routeLinks(suggestedRoutes.slice())}
   <a href="/literature#relations">完整文学关系与书目</a>
  </footer>}
 </section>;
}
