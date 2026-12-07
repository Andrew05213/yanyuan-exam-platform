"use client";
import {useEffect,useState} from "react";
import type {Entity,Relation,Source} from "./network";
import {entityHref,readerHref} from "./identity";
import "./star-map.css";

type Edge=Relation & {left:Entity;right:Entity;citation:Source};
type Cluster={id:string;name:string;count:number};
type Overview={clusters:Cluster[];kinds:string[];types:string[];bridges:{left:string;right:string;edge:Edge}[]};
type Slice={nodes?:Entity[];edges?:Edge[];focus?:Entity;total:number};
type Star={id:string;name:string;hint:string};
type Line={from:string;to:string};
const nodeStar=(n:Entity):Star=>({id:n.id,name:n.name,hint:n.kind});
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
function Diagram({stars,lines,mode,select}:{stars:Star[];lines:Line[];mode:string;select:(id:string)=>void}){
 const compact=mode==="path",local=mode==="local";
 const rows=Math.ceil(stars.length/(compact?1:3));
 const height=compact?stars.length*68+40:local?Math.max(245,Math.ceil((stars.length-1)/2)*74+28):rows*73+40;
 const points=new Map(stars.map((s,i)=>{
  if(compact)return [s.id,{x:50+(i%2?12:-12),y:48+i*68}];
  if(local)return [s.id,i===0?{x:50,y:height/2}:{x:i%2?18:82,y:46+Math.floor((i-1)/2)*74}];
  return [s.id,{x:[17,50,83][i%3],y:42+Math.floor(i/3)*73+(i%3===1?13:0)}];
 }));
 return <div className={"star-diagram "+(compact?"star-path":"")} style={{height}} aria-label="可探索的二维星图">
  <svg aria-hidden="true" width="100%" height="100%">{lines.map(({from,to},i)=>{
   const a=points.get(from),b=points.get(to);return a&&b&&<line key={i} x1={a.x+"%"} y1={a.y} x2={b.x+"%"} y2={b.y}/>;
  })}</svg>
  {stars.map(s=>{const p=points.get(s.id)!;return <button className="star-point" key={s.id} style={{left:p.x+"%",top:p.y}} onClick={()=>select(s.id)} title={s.name}><span>{s.hint}</span><strong>{s.name}</strong></button>;})}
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
 useEffect(()=>{setList(matchMedia("(max-width: 700px), (prefers-reduced-motion: reduce)").matches);},[]);
 const overview=useDomain<Overview>("stars=overview");
 const query=new URLSearchParams({stars:mode,lang,q:term,kind,type,id,target,page:String(page)});
 const slice=useDomain<Slice>(mode==="overview"?"":query.toString());
 const data=slice.data,edges=data?.edges??[],all=overview.data;
 function browse(next:string){view(next);paginate(0);setType("");}
 function openNode(value:string){focus(value);end("");browse("local");}
 function openGroup(value:string){group(value);search("");setKind("");browse("cluster");}
 function searchWorks(language:string,words:string){group(language);search(words);setKind("作品");browse("search");}
 function route(a:string,b:string){focus(a);end(b);pin(null);browse("path");}
 function reset(){group("");search("");setKind("");pin(null);browse("overview");}
 const browsing=mode==="cluster"||mode==="search";
 const clusterName=all?.clusters.find(c=>c.id===lang)?.name;
 const bridgeSet=new Set(all?.bridges.flatMap(b=>[b.left,b.right]));
 let stars:Star[]=[],lines:Line[]=[];
 if(mode==="overview"&&all){
  stars=all.clusters.filter(c=>bridgeSet.has(c.id)).map(c=>({id:c.id,name:c.name,hint:c.count+" 个节点"}));
  lines=all.bridges.map(b=>({from:b.left,to:b.right}));
 }else if(browsing){stars=(data?.nodes??[]).map(nodeStar);}
 else if(data?.focus){
  const ordered=new Map([[data.focus.id,data.focus]]);
  for(const e of edges){ordered.set(e.from,e.left);ordered.set(e.to,e.right);}
  stars=[...ordered.values()].map(nodeStar);lines=edges;
 }
 const choose=mode==="overview"?openGroup:openNode;
 const records=mode==="overview"?all?.bridges.map(b=>b.edge)??[]:edges;
 return <section className="literary-atlas star-atlas" aria-label="文学知识星图">
  <header className="atlas-heading"><div><h2>文学知识星图</h2><p>从语种群落进入作品与作家，沿每条关系查阅出处。</p></div><button aria-pressed={list} onClick={()=>setList(!list)}>{list?"切换到二维星图":"切换到列表"}</button></header>
  <div className="star-controls"><button onClick={reset}>全景</button><label>语种群落<select value={lang} onChange={e=>e.target.value?openGroup(e.target.value):reset()}><option value="">所有群落</option>{all?.clusters.map(c=><option value={c.id} key={c.id}>{c.name}（{c.count}）</option>)}</select></label>
  <label>搜索名称或多语别名<input type="search" maxLength={160} value={term} onChange={e=>{search(e.target.value);browse("search");}}/></label>
  <label>实体类型<select value={kind} onChange={e=>{setKind(e.target.value);browse("search");}}><option value="">全部类型</option>{all?.kinds.map(k=><option key={k}>{k}</option>)}</select></label>
  {(mode==="path"||mode==="local")&&<label>关系类型<select value={type} onChange={e=>{setType(e.target.value);paginate(0);}}><option value="">全部关系</option>{all?.types.map(t=><option key={t}>{t}</option>)}</select></label>}</div>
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
  {start&&<p role="status">路径起点：{start.name}。搜索并打开终点后连接。 <button onClick={()=>pin(null)}>清除起点</button></p>}
  <h3>{mode==="overview"?"全景 · 跨语种桥":mode==="path"?"连续阅读路径":mode==="local"?data?.focus?.name:clusterName??"全部实体"}</h3>
  {(overview.error||slice.error)&&<p role="alert">星图读取失败。<a href="/literature#relations">打开文学关系列表</a></p>}
  {(!all||mode!=="overview"&&!data)&&!overview.error&&!slice.error&&<p role="status">正在读取星图…</p>}
  {data?.focus&&<p>{data.focus.kind}{data.focus.genre&&" · "+data.focus.genre}{data.focus.region&&" · "+data.focus.region}{data.focus.originalLanguage&&" · 原作语种 "+data.focus.originalLanguage}{data.focus.versionLanguage&&" · 版本语种 "+data.focus.versionLanguage}</p>}
  {data?.focus&&<div className="star-routes"><a href={entityHref(data.focus.id)}>查看原关系页</a>{data.focus.workId&&<a href={readerHref(data.focus.workId)}>打开作品研习</a>}
   {mode==="local"&&<button onClick={()=>{pin(data.focus!);group("");setKind("");search("");browse("search");}}>设为路径起点</button>}
   {mode==="local"&&start&&start.id!==id&&<button onClick={()=>route(start.id,id)}>连接到此处</button>}</div>}
  {mode==="path"&&edges.length>0&&<p className="star-itinerary">{stars.map(s=>s.name).join(" › ")}</p>}
  {!list&&stars.length>0&&<Diagram mode={mode} stars={stars} lines={lines} select={choose}/>}
  {list&&<ul className="star-list">{stars.map(s=><li key={s.id}><button onClick={()=>choose(s.id)}>{s.name} <small>{s.hint}</small></button></li>)}</ul>}
  {mode==="overview"&&<p>选择群落可展开节点。群落可重叠；图中连线对应下方的文献记录。</p>}
  {data&&data.total===0&&<p role="status">{mode==="path"?"六步内没有符合条件的文献路径。":"当前条件下没有记录。"}</p>}
  {(browsing||mode==="local")&&data&&<nav aria-label="星图分页"><button disabled={!page} onClick={()=>paginate(page-1)}>上一页</button> {data.total? page+1:0} / {Math.ceil(data.total/12)} <button disabled={(page+1)*12>=data.total} onClick={()=>paginate(page+1)}>下一页</button></nav>}
  {records.length>0&&<section className="star-evidence"><h3>关系与出处</h3>{records.map(e=><details key={[e.from,e.to,e.type,e.source].join("|")}><summary>{e.left.name} — {evidenceLabel(e)} → {e.right.name}</summary><p>{e.evidence}</p><p>{e.status} · {e.year??"年代未载"}</p><a href={e.citation.url}>{e.citation.publisher} · {e.citation.title}</a><p>{e.locator??e.citation.locator}</p>{e.referenceUrl&&<p><a href={e.referenceUrl}>查看原始书目记录</a></p>}{e.citation.licenseUrl&&<a href={e.citation.licenseUrl}>{e.citation.license}</a>}</details>)}</section>}
 </section>;
}

