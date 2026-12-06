"use client";
import {useEffect,useId,useState} from "react";
import type {Entity,Relation,Source} from "./network";
import {entityHref,readerHref} from "./identity";
import "./star-map.css";

type Edge=Relation & {left:Entity;right:Entity;citation:Source};
type Cluster={id:string;name:string;count:number};
type Bridge={left:string;right:string;edge:Edge};
type Overview={clusters:Cluster[];kinds:string[];types:string[];bridges:Bridge[];galaxyBridges?:Bridge[]};
type Slice={nodes?:Entity[];edges?:Edge[];focus?:Entity;total:number};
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
  fetch("/api/literature/domain?"+query,{signal:controller.signal}).then(async r=>{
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
    data-size={s.size??1} aria-pressed={overview?s.id===selected:undefined} title={s.name}>
    <i aria-hidden="true"/><strong>{s.name}</strong><span>{s.hint}</span>
   </button>;
  })}
 </div>;
}
const classicalRoutes=[
 ["巴利《法句经》 · Müller 英译","work:pali-dhammapada","edition:classical:pg:2017"],
 ["希腊《诗学》 · Butcher 英译","work:classical:poetics","edition:classical:pg:1974"],
 ["阿拉伯《一千零一夜》 · Lane 英译","work:catalog:world_ar-nights","edition:classical:pg:34206"],
 ["梵语《沙恭达罗》 · Ryder 英译","work:catalog:world_sa-shakuntala","edition:classical:pg:16659"],
 ["《迷途指津》 · 犹太阿拉伯语至希伯来语","edition:loc:2021667527","translation:guide:ibn-tibbon"],
] as const;
const frenchCurrents=[
 ["浪漫主义","romanticism"],["自然主义","naturalism"],["颓废派","decadence"],
 ["存在主义","existentialism"],["文学现代主义","modernism"],
] as const;

export function StarMap(){
 const [mode,view]=useState("overview"),[lang,group]=useState(""),[term,search]=useState(""),[kind,setKind]=useState(""),[type,setType]=useState("");
 const [id,focus]=useState(""),[target,end]=useState(""),[start,pin]=useState<Entity|null>(null),[page,paginate]=useState(0);
 const [list,setList]=useState(true);
 const [sector,selectSector]=useState("");
 const [selectedEvidence,selectEvidence]=useState(-1);
 const evidencePrefix=useId();
 useEffect(()=>{setList(matchMedia("(max-width: 700px), (prefers-reduced-motion: reduce)").matches);},[]);
 const overview=useDomain<Overview>("stars=overview");
 const query=new URLSearchParams({stars:mode,lang,q:term,kind,type,id,target,page:String(page)});
 const slice=useDomain<Slice>(mode==="overview"?"":query.toString());
 const data=slice.data,edges=data?.edges??[],all=overview.data;
 function browse(next:string){view(next);paginate(0);setType("");selectEvidence(-1);if(next!=="overview")selectSector("");}
 function openNode(value:string){focus(value);end("");browse("local");}
 function openGroup(value:string){group(value);search("");setKind("");browse("cluster");}
 function searchWorks(language:string,words:string){group(language);search(words);setKind("作品");browse("search");}
 function route(a:string,b:string){focus(a);end(b);pin(null);browse("path");}
 function reset(){group("");search("");setKind("");pin(null);selectSector("");browse("overview");}
 const browsing=mode==="cluster"||mode==="search";
 const cluster=all?.clusters.find(c=>c.id===lang);
 const clusterName=cluster&&sectorName(cluster);
 const visibleBridges=(all?.galaxyBridges??all?.bridges??[]).filter(b=>b.left===sector||b.right===sector);
 function revealEvidence(index:number){
  selectEvidence(index);
  requestAnimationFrame(()=>document.getElementById(evidencePrefix+index)?.focus());
 }
 let stars:Star[]=[],lines:Line[]=[];
 if(mode==="overview"&&all){
  stars=all.clusters.filter(c=>sectors.has(c.id)).map(c=>({id:c.id,name:sectorName(c),hint:c.count+" 个节点",size:sectors.get(c.id)![2]}));
  lines=visibleBridges.map(b=>({from:b.left,to:b.right,record:b.edge}));
 }else if(browsing){stars=(data?.nodes??[]).map(nodeStar);}
 else if(data?.focus){
  const ordered=new Map([[data.focus.id,data.focus]]);
  for(const e of edges){ordered.set(e.from,e.left);ordered.set(e.to,e.right);}
  stars=[...ordered.values()].map(nodeStar);lines=edges.map(record=>({from:record.from,to:record.to,record}));
 }
 const choose=mode==="overview"?openGroup:openNode;
 const records=mode==="overview"? (list?(all?.bridges??[]):visibleBridges).map(b=>b.edge):edges;
 const selectedSector=mode==="overview"?all?.clusters.find(c=>c.id===sector):undefined;
 return <section className="literary-atlas star-atlas" aria-label="文学知识星图">
  <header className="atlas-heading"><div><h2>文学银河图</h2><p>探索语种星区，沿有出处的航线阅读作品与作家。</p></div><button aria-pressed={list} onClick={()=>setList(!list)}>{list?"切换到二维星图":"切换到列表"}</button></header>
  <div className="star-controls"><button onClick={reset}>全景</button><label>语种群落<select value={lang} onChange={e=>e.target.value?openGroup(e.target.value):reset()}><option value="">所有群落</option>{all?.clusters.map(c=><option value={c.id} key={c.id}>{sectorName(c)}（{c.count}）</option>)}</select></label>
  <label>搜索名称或多语别名<input type="search" maxLength={160} value={term} onChange={e=>{search(e.target.value);browse("search");}}/></label>
  <label>实体类型<select value={kind} onChange={e=>{setKind(e.target.value);browse("search");}}><option value="">全部类型</option>{all?.kinds.map(k=><option key={k}>{k}</option>)}</select></label>
  {(mode==="path"||mode==="local")&&<label>关系类型<select value={type} onChange={e=>{setType(e.target.value);paginate(0);}}><option value="">全部关系</option>{all?.types.map(t=><option key={t}>{t}</option>)}</select></label>}</div>
  {start&&<p role="status">路径起点：{start.name}。搜索并打开终点后连接。 <button onClick={()=>pin(null)}>清除起点</button></p>}
  <h3>{mode==="overview"?"全景 · 跨语种桥":mode==="path"?"连续阅读路径":mode==="local"?data?.focus?.name:clusterName??"全部实体"}</h3>
  {(overview.error||slice.error)&&<p role="alert">星图读取失败。<a href="/literature#relations">打开文学关系列表</a></p>}
  {(!all||mode!=="overview"&&!data)&&!overview.error&&!slice.error&&<p role="status">正在读取星图…</p>}
  {data?.focus&&<p>{data.focus.kind}{data.focus.genre&&" · "+data.focus.genre}{data.focus.region&&" · "+data.focus.region}{data.focus.originalLanguage&&" · 原作语种 "+data.focus.originalLanguage}{data.focus.versionLanguage&&" · 版本语种 "+data.focus.versionLanguage}</p>}
  {data?.focus&&<div className="star-routes"><a href={entityHref(data.focus.id)}>查看原关系页</a>{data.focus.workId&&<a href={readerHref(data.focus.workId)}>打开作品研习</a>}
   {mode==="local"&&<button onClick={()=>{pin(data.focus!);group("");setKind("");search("");browse("search");}}>设为路径起点</button>}
   {mode==="local"&&start&&start.id!==id&&<button onClick={()=>route(start.id,id)}>连接到此处</button>}</div>}
  {mode==="path"&&edges.length>0&&<p className="star-itinerary">{stars.map(s=>s.name).join(" › ")}</p>}
  {!list&&stars.length>0&&<>
   <div className="galaxy-legend"><span>实线 · 文献关系</span><span>虚线 · 编者对读</span><span>星体大小 · 导航层级</span></div>
   <Diagram mode={mode} stars={stars} lines={lines} selected={sector} showEvidence={revealEvidence}
    select={mode==="overview"?value=>{selectSector(value);selectEvidence(-1);}:choose}/>
   {selectedSector&&<div className="galaxy-selection">
    <button onClick={()=>openGroup(selectedSector.id)}>进入{sectorName(selectedSector)}星区</button>
    <span>{visibleBridges.length?visibleBridges.length+" 条可查出处的航线":"可进入星区浏览作品与作家"}</span>
   </div>}
  </>}
  {list&&<ul className="star-list">{stars.map(s=><li key={s.id}><button onClick={()=>choose(s.id)}>{s.name} <small>{s.hint}</small></button></li>)}</ul>}
  {mode==="overview"&&!list&&!selectedSector&&<p>选择一颗主星以点亮航线。</p>}
  {data&&data.total===0&&<p role="status">{mode==="path"?"六步内没有符合条件的文献路径。":"当前条件下没有记录。"}</p>}
  {(browsing||mode==="local")&&data&&<nav aria-label="星图分页"><button disabled={!page} onClick={()=>paginate(page-1)}>上一页</button> {data.total? page+1:0} / {Math.ceil(data.total/12)} <button disabled={(page+1)*12>=data.total} onClick={()=>paginate(page+1)}>下一页</button></nav>}
  <nav className="star-routes" aria-label="有出处的阅读路径"><button onClick={()=>route("author:tagore","author:yeats")}>泰戈尔 · 英语选译本 · 叶芝</button><button onClick={()=>route("author:kawabata","work:everlasting-sorrow")}>从川端康成追读《长恨歌》</button><button onClick={()=>route("work:lu-xun-home","edition:aozora:59433")}>鲁迅《故乡》 · 佐藤春夫日译</button><button onClick={()=>route("work:book-of-tea","edition:aozora:1276")}>冈仓觉三《茶之书》 · 村冈博日译</button><button onClick={()=>route("work:poe-gold-bug","edition:aozora:2525")}>爱伦·坡《金甲虫》 · 佐佐木直次郎日译</button><button onClick={()=>route("work:aozora-43555","edition:aozora:43555")}>莫泊桑《项链》 · 法语至日语</button><button onClick={()=>route("work:aozora-55891","edition:aozora:55891")}>托马斯·曼《死于威尼斯》 · 德语至日语</button><button onClick={()=>route("work:catalog:world_fr-madame","edition:oclc:75417085")}>《包法利夫人》 · 法语至德语</button><button onClick={()=>route("work:pg:27166","edition:aozora:43019")}>《呐喊》 ·《一件小事》日译</button><button onClick={()=>route("work:pg:18166","edition:conha19:nh0119")}>何塞·马蒂《不幸的友谊》</button><button onClick={()=>route("work:quiroga:feather-pillow","edition:isbn:9780292715417")}>基罗加《羽毛枕》 · Peden 英译</button></nav>
  <details><summary>古典作品的译介</summary>
   <nav className="star-routes" aria-label="古典作品译介">{classicalRoutes.map(([name,a,b])=><button key={a} onClick={()=>route(a,b)}>{name}</button>)}</nav>
  </details>
  <nav className="star-routes" aria-label="中文和拉美西语作品">
   <button onClick={()=>searchWorks("zh","古典 诗")}>中文古典诗歌</button>
   <button onClick={()=>searchWorks("zh","现代 小说")}>中文现代小说</button>
   <button onClick={()=>searchWorks("es","拉丁美洲 十四行诗")}>拉美十四行诗</button>
   <button onClick={()=>searchWorks("es","拉丁美洲 小说")}>拉美小说</button>
  </nav>
  <details><summary>英语诗歌与法国文学流派</summary>
   <nav className="star-routes" aria-label="英语诗歌与法国文学流派">
    <button onClick={()=>searchWorks("en","诗")}>英语诗集与叙事诗</button>
    <button onClick={()=>route("author:shakespeare","edition:classical:pg:25694")}>莎士比亚《维纳斯与阿多尼斯》 · Guizot 法译</button>
    {frenchCurrents.map(([name,slug])=><button key={slug} onClick={()=>openNode("school:french-"+slug)}>法国{name}</button>)}
   </nav>
  </details>
  {records.length>0&&<section className="star-evidence"><h3>关系与出处</h3>{records.map((e,i)=><details key={[e.from,e.to,e.type,e.source].join("|")} open={i===selectedEvidence||undefined}><summary id={evidencePrefix+i}>{e.left.name} — {evidenceLabel(e)} → {e.right.name}</summary><p>{e.evidence}</p><p>{e.status} · {e.year??"年代未载"}</p><a href={e.citation.url}>{e.citation.publisher} · {e.citation.title}</a><p>{e.locator??e.citation.locator}</p>{e.referenceUrl&&<p><a href={e.referenceUrl}>查看原始书目记录</a></p>}{e.citation.licenseUrl&&<a href={e.citation.licenseUrl}>{e.citation.license}</a>}</details>)}</section>}
 </section>;
}

