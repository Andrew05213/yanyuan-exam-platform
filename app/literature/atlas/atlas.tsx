"use client";
import {researchRequest} from "@/lib/research-session";
import {useEffect,useRef,useState} from "react";
import {entityHref,graphHref,readerHref} from "./identity";
import {atlasDataNotes,atlasLanguages,atlasPlaces,type AtlasAuthor,type AtlasEvent,type AtlasPlace} from "./data";
import {atlasBirthEra,atlasBirthEras,atlasStarHref,eventReadings,mapAuthors,mapCoordinateSources,mapEvents,mapPlaces,mapSources,unmappedReadings} from "./atlas-coverage";
import type {AtlasReadings} from "./atlas-reading-domain";
import {worldLand} from "./world-land";

type View="map"|"timeline";
const labels:Record<AtlasEvent["kind"],string>={life:"生平",work:"作品",travel:"迁徙与旅行",award:"荣誉"};
const precision:Record<AtlasPlace["precision"],string>={city:"城市",village:"村庄",region:"区域",estate:"庄园"};
const project=(lon:number,lat:number)=>({x:(lon+180)/360*1000,y:(90-lat)/180*500});
const continents=[
 ["北美洲",-108,51],["南美洲",-57,-14],["欧洲",21,70],["非洲",19,12],["亚洲",88,49],["大洋洲",135,-24],
] as const;
const labelPlaces=new Set(["aracataca","buenos-aires","stratford","paris","moscow","tokyo","shaoxing"]);
const shortNames:Record<string,string>={shakespeare:"莎士比亚",hugo:"雨果",pushkin:"普希金","garcia-marquez":"加西亚·马尔克斯",cortazar:"科塔萨尔"};
const countries=[...new Set(mapPlaces.map(p=>p.country))].sort((a,b)=>a.localeCompare(b,"zh"));
const originalPlaces=new Set(atlasPlaces.map(p=>p.id));
const source=(id:string)=>mapSources.find(s=>s.id===id);
const person=(id:string)=>mapAuthors.find(a=>a.id===id);
const location=(id:string)=>mapPlaces.find(p=>p.id===id);
const sourceLink=(id:string)=>{const s=source(id);return s?<a href={s.url} target="_blank" rel="noreferrer">{s.publisher} · {s.title}</a>:null;};
const yearLabel=(e:AtlasEvent)=>(e.approximate?"约 ":"")+e.year+(e.endYear?"—"+e.endYear:"");
const lifespan=(a:AtlasAuthor)=>a.birthYear&&a.deathYear?"生卒 "+a.birthYear+"–"+a.deathYear:"生卒年代待考";
const periodLabel=(l:AtlasAuthor["locations"][number])=>{
 if(l.startYear===undefined)return l.endYear===undefined?"年代待考":"截至 "+l.endYear+" 年";
 return l.endYear!==undefined&&l.endYear!==l.startYear?l.startYear+"–"+l.endYear+" 年":l.startYear+" 年";
};
function AuthorButton({a,onClick,active=false}:{a:AtlasAuthor;onClick:(id:string)=>void;active?:boolean}){
 return <button type="button" className="atlas-author-chip" aria-pressed={active} onClick={()=>onClick(a.id)}>
  <strong>{a.name}</strong><span>{lifespan(a)}</span><small>{atlasLanguages.find(l=>l.id===a.language)?.label} · {a.period}</small>
 </button>;
}
function ReadingLinks({author}:{author:string}){
 const [data,setData]=useState<AtlasReadings|null>(null);
 const [failed,setFailed]=useState(false);
 useEffect(()=>{
  const abort=new AbortController();
  researchRequest("/api/literature/domain?"+new URLSearchParams({atlasAuthor:author}),{signal:abort.signal})
   .then(r=>{if(!r.ok)throw Error("地图作品请求失败");return r.json() as Promise<AtlasReadings>;})
   .then(value=>{if(!abort.signal.aborted)setData(value);},()=>{if(!abort.signal.aborted)setFailed(true);});
  return()=>abort.abort();
 },[author]);
 return <section className="atlas-reading-links" aria-label="精选作品">
  <h4>精选作品</h4>
  {data?.authorInStars&&<p><a href={atlasStarHref(author)}>{data.authorHasArticle?"读作家正文":"查看作家星图词条"}</a></p>}
  {data?.works.length?<ul>{data.works.map(work=><li key={work.id}>
   <a href={atlasStarHref(work.id)}>《{work.name}》<small>{work.hasArticle?"读正文":"星图词条"}</small></a>
   {work.workId&&<a className="atlas-reader-link" href={readerHref(work.workId)} aria-label={"研习《"+work.name+"》"}>研习资料</a>}
  </li>)}</ul>:<p>{failed?"精选作品暂时无法加载。":data?"此作家暂无已入选原作。":"正在加载精选作品…"}</p>}
  <p><a href={entityHref(author)}>查看作家与完整文献关系</a></p>
 </section>;
}
const defaults={view:"map" as View,language:"all",country:"all",era:"all",query:"",kind:"all",fromYear:1500,toYear:2026,place:"beijing",author:""};
type Position=typeof defaults;
const params={view:"atlasView",language:"atlasLang",country:"atlasCountry",era:"atlasEra",query:"atlasQuery",kind:"atlasKind",fromYear:"atlasFrom",toYear:"atlasTo",place:"place",author:"atlasAuthor"} as const;
function readPosition(){
 const q=new URLSearchParams(window.location.search);
 const array=(key:keyof Position,values:readonly string[])=>{const value=q.get(params[key]);return value&&values.includes(value)?value:defaults[key] as string;};
 const year=(key:"fromYear"|"toYear")=>{const value=Number(q.get(params[key]));return Number.isInteger(value)&&value>=1500&&value<=2026?value:defaults[key];};
 const place=q.get(params.place),author=q.get(params.author);
 return {
  view:array("view",["map","timeline"]) as View,
  language:array("language",atlasLanguages.map(l=>l.id)),country:array("country",countries),
  era:array("era",atlasBirthEras.map(e=>e.id)),kind:array("kind",Object.keys(labels)),
  query:(q.get(params.query)??"").slice(0,120),fromYear:year("fromYear"),toYear:year("toYear"),
  place:place===""||place&&location(place)?place:defaults.place,author:author&&person(author)?author:"",
 };
}

export function LiteraryAtlas(){
 const [position,setPosition]=useState<Position>(()=>typeof window==="undefined"?defaults:readPosition());
 const details=useRef<HTMLElement>(null);
 const {view,language,country,era,query,kind,fromYear,toYear}=position;
 const update=(patch:Partial<Position>)=>{
  const next={...position,...patch};
  setPosition(next);
  const url=new URL(window.location.href);
  for(const key of Object.keys(params) as (keyof Position)[]){
   if(next[key]===defaults[key])url.searchParams.delete(params[key]);
   else url.searchParams.set(params[key],String(next[key]));
  }
  history.replaceState(history.state,"",url);
 };
 const q=query.trim().toLocaleLowerCase();
 const placeInRegion=(p:AtlasPlace)=>country==="all"||country===p.country;
 const placesById=new Map(mapPlaces.filter(placeInRegion).map(p=>[p.id,p]));
 const matchesYear=(start?:number,end?:number)=>fromYear<=toYear&&(start??1500)<=toYear&&(end??start??2026)>=fromYear;
 const locationMatches=(l:AtlasAuthor["locations"][number])=>placesById.has(l.placeId)&&matchesYear(l.startYear,l.endYear);
 const writers=mapAuthors.filter(a=>(language==="all"||a.language===language)&&(era==="all"||atlasBirthEra(a.birthYear)===era)
  &&(country==="all"||a.locations.some(locationMatches))
  &&(!q||[a.name,a.originalName,a.period,a.summary,...a.locations.flatMap(l=>{const p=location(l.placeId);return [p?.name,p?.localName,p?.country,l.note];})].join(" ").toLocaleLowerCase().includes(q)
   ||mapEvents.some(e=>e.authorId===a.id&&e.title.toLocaleLowerCase().includes(q))));
 const writerIds=new Set(writers.map(a=>a.id));
 const visibleEvents=mapEvents.filter(e=>writerIds.has(e.authorId)&&matchesYear(e.year,e.endYear)&&(kind==="all"||kind===e.kind)
  &&(country==="all"||e.placeId&&placesById.has(e.placeId))
  &&(!q||[e.title,e.description,person(e.authorId)?.name,location(e.placeId??"")?.name].join(" ").toLocaleLowerCase().includes(q)))
  .sort((a,b)=>a.year-b.year||a.id.localeCompare(b.id));
 const writersAt=new Map<string,AtlasAuthor[]>();
 for(const a of writers){
  for(const id of new Set(a.locations.filter(locationMatches).map(l=>l.placeId))){
   const list=writersAt.get(id)??[];
   list.push(a);writersAt.set(id,list);
  }
 }
 const visiblePlaces=mapPlaces.filter(p=>writersAt.has(p.id));
 const place=visiblePlaces.find(p=>p.id===position.place);
 const author=writers.find(a=>a.id===position.author);
 const placeWriters=place?writersAt.get(place.id)??[]:[];
 const browseWriters=country==="all"?writers.filter(a=>a.locations.some(locationMatches)):writers;
 const unmapped=unmappedReadings.filter(a=>(language==="all"||a.language===language)&&(!q||[a.name,a.title].some(s=>s.includes(q))));
 const showDetails=()=>{
  if(window.matchMedia("(max-width: 900px)").matches)requestAnimationFrame(()=>details.current?.scrollIntoView({block:"start"}));
 };
 const choosePlace=(id:string)=>{update({place:id,author:""});showDetails();};
 const chooseAuthor=(id:string)=>{update({author:id});showDetails();};
 const locations=(a:AtlasAuthor,placeId?:string)=>a.locations.filter(l=>placeId===undefined||l.placeId===placeId&&locationMatches(l));
 const experience=(l:AtlasAuthor["locations"][number],index:number,showPlace:boolean)=><div className="atlas-experience" key={l.placeId+"-"+index}>
  {showPlace&&<button type="button" onClick={()=>choosePlace(l.placeId)}>{location(l.placeId)?.name??l.placeId}</button>}
  <span>{l.role} · 当地记录 {periodLabel(l)}</span><p>{l.note}</p>{sourceLink(l.sourceId)}
 </div>;
 const authorDetails=(a:AtlasAuthor)=><>
  <span className="atlas-kicker">{atlasLanguages.find(l=>l.id===a.language)?.label} · {a.period}</span>
  <h3>{a.name}</h3><p className="atlas-native">{a.originalName} · {lifespan(a)}</p><p>{a.summary}</p>
  <ReadingLinks key={a.id} author={"author:"+a.id}/>
  <h4>生平地点</h4>{locations(a).map((l,i)=><article key={i} className="atlas-link-record">{experience(l,i,true)}</article>)}
  <h4>人物资料来源</h4>{a.sourceIds.map(id=><p key={id} className="atlas-source-line">{sourceLink(id)}</p>)}
 </>;
 return <section className="literary-atlas" aria-labelledby="atlas-title">
  <header className="atlas-heading"><div><h2 id="atlas-title">文学地图与作家时间轴</h2>
   <p>按地区、原作语种和出生年代找作家，沿已核实的地点经历读到代表作品。</p></div>
   <div className="atlas-view-switch" role="group" aria-label="选择探索方式"><button type="button" aria-pressed={view==="map"} onClick={()=>update({view:"map"})}>文学地图</button><button type="button" aria-pressed={view==="timeline"} onClick={()=>update({view:"timeline"})}>作家时间轴</button></div>
  </header>
  <div className="atlas-filters">
   <label>原作语种<select value={language} onChange={e=>update({language:e.target.value,author:""})}><option value="all">全部重点语种</option>{atlasLanguages.map(l=><option key={l.id} value={l.id}>{l.label} · {l.native}</option>)}</select></label>
   <label className="atlas-search">搜索作家、地点或作品<input maxLength={120} value={query} onChange={e=>update({query:e.target.value})} placeholder="例如：鲁迅、Prague、雪国"/></label>
   <label>事件类型<select value={kind} onChange={e=>update({kind:e.target.value})}><option value="all">全部事件</option>{Object.entries(labels).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label>
   <label>起始年份<input type="number" min="1500" max="2026" value={fromYear} onChange={e=>update({fromYear:Math.max(1500,Math.min(2026,Number(e.target.value)||1500))})}/></label>
   <label>结束年份<input type="number" min="1500" max="2026" value={toYear} onChange={e=>update({toYear:Math.max(1500,Math.min(2026,Number(e.target.value)||2026))})}/></label>
   <button type="button" className="atlas-reset" onClick={()=>update({...defaults,view})}>重置筛选</button>
  </div>
  <div className="atlas-map-tools">
   <label>地点所在国家或地区<select value={country} onChange={e=>update({country:e.target.value,author:"",place:""})}><option value="all">全部地区</option>{countries.map(c=><option key={c}>{c}</option>)}</select></label>
   <label>作家出生年代<select value={era} onChange={e=>update({era:e.target.value,author:""})}><option value="all">全部年代</option>{atlasBirthEras.map(e=><option key={e.id} value={e.id}>{e.label}</option>)}</select></label>
  </div>
  {fromYear>toYear&&<p className="atlas-warning" role="alert">起始年份不能晚于结束年份，请调整筛选范围。</p>}
  <div className="atlas-stats"><span><strong>{view==="map"?browseWriters.length:writers.length}</strong> 位作家</span><span><strong>{visiblePlaces.length}</strong> 个地点</span><span><strong>{visibleEvents.length}</strong> 条时间记录</span></div>
  {view==="map"?<div className="atlas-map-layout">
   <div className="atlas-map-panel">
    <div className="atlas-map-title"><div><h3>全球文学地图</h3><p>选择地图标记或下方地点，查看关联作家。</p></div><span>城市／区域示意</span></div>
    <div className="atlas-map-scroll"><svg className="atlas-world-map" viewBox="0 18 1000 454" role="group" aria-label="全球文学地点分布图">
     <rect width="1000" height="500" className="atlas-map-water"/>
     {worldLand.map((path,i)=><path key={i} d={path} fillRule="evenodd" className="atlas-map-land"/>)}
     {continents.map(([name,lon,lat])=>{const p=project(lon,lat);return <text key={name} x={p.x} y={p.y} className="atlas-continent" aria-hidden="true">{name}</text>;})}
     {visiblePlaces.map(p=>{
      const pos=project(p.lon,p.lat),people=writersAt.get(p.id)!,active=place?.id===p.id;
      const eras=new Set(people.map(a=>atlasBirthEra(a.birthYear)));
      return <g key={p.id} role="button" tabIndex={0} aria-label={p.name+"，关联"+people.length+"位作家"} aria-pressed={active}
       onClick={()=>choosePlace(p.id)} onKeyDown={e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();choosePlace(p.id);}}}
       className={"atlas-map-marker"+(active?" is-active":"")} data-era={eras.size===1?[...eras][0]:"mixed"}>
       <circle cx={pos.x} cy={pos.y} r={active?9:6}/><circle cx={pos.x} cy={pos.y} r={active?15:11} className="atlas-map-marker-halo"/><title>{p.name} · {p.country} · {people.map(a=>a.name+" "+lifespan(a)).join("、")}</title>
      </g>;
     })}
     {visiblePlaces.filter(p=>labelPlaces.has(p.id)&&p.id!==place?.id).map(p=>{
      const pos=project(p.lon,p.lat),a=writersAt.get(p.id)![0],left=p.id==="shaoxing"||p.id==="stratford";
      const x=pos.x+(left?-13:13);
      return <text key={p.id} x={x} y={pos.y-11} textAnchor={left?"end":"start"} className="atlas-map-label atlas-representative-label" aria-hidden="true">
       {shortNames[a.id]??a.name}<tspan x={x} dy="17">{a.birthYear&&a.deathYear?a.birthYear+"–"+a.deathYear:"年代待考"}</tspan>
      </text>;
     })}
     {place&&(()=>{const pos=project(place.lon,place.lat);return <text x={Math.min(930,Math.max(10,pos.x+13))} y={Math.max(43,pos.y-13)} className="atlas-map-label atlas-active-label" aria-hidden="true">{place.name}</text>;})()}
    </svg></div>
    <ul className="atlas-era-legend" aria-label="点位颜色按作家出生年代">
     {atlasBirthEras.map(e=><li key={e.id} data-era={e.id}><i/>{e.label}</li>)}<li data-era="mixed"><i/>多个年代</li>
    </ul>
    <p className="atlas-map-note">点位颜色按作家出生年代。名单列出生卒，当地经历另记年份。底图采用 Natural Earth 海岸线，点位为城市或区域代表位置。</p>
    {visiblePlaces.length?<div className="atlas-place-list" aria-label="地点列表">{visiblePlaces.map(p=><button key={p.id} type="button" aria-pressed={place?.id===p.id} onClick={()=>choosePlace(p.id)}>{p.name}<small>{p.country}</small></button>)}</div>:<p className="atlas-empty">当前条件下没有已核实的地点。</p>}
   </div>
   <aside className="atlas-detail-panel" ref={details} aria-label="地图地点与作家详情">
    {author?<>{place&&<button className="atlas-reset" type="button" onClick={()=>choosePlace(place.id)}>返回{place.name}</button>}{authorDetails(author)}</>:place?<><span className="atlas-kicker">地点资料 · {precision[place.precision]}</span><h3>{place.name}</h3><p className="atlas-native">{place.localName} · {place.country}</p><p>{place.note}</p>
     {originalPlaces.has(place.id)?<p><a href={entityHref("place:"+place.id)}>查看地点、人物与来源</a> · <a href={graphHref("place:"+place.id)}>在知识图谱中关联笔记及文献</a></p>:<p><a href={mapCoordinateSources[place.id]} target="_blank" rel="noreferrer">代表坐标来源</a></p>}
     <h4>关联作家与当地经历</h4>{placeWriters.map(a=><article className="atlas-link-record" key={a.id}>
      <AuthorButton a={a} onClick={chooseAuthor}/>{locations(a,place.id).map((l,i)=>experience(l,i,false))}
     </article>)}</>:<>
     <span className="atlas-kicker">地图作家</span><h3>{country==="all"?"符合筛选的作家":country+"的地点与作家"}</h3>
     {browseWriters.length?<div className="atlas-author-list">{browseWriters.map(a=><AuthorButton key={a.id} a={a} onClick={chooseAuthor}/>)}</div>:<p>当前筛选没有可显示的作家地点记录。</p>}
    </>}
   </aside>
  </div>:<div className="atlas-timeline-layout">
   <div className="atlas-timeline"><div className="atlas-map-title"><div><h3>作家与作品时间轴</h3><p>按记录年份排列生平、迁徙、作品与荣誉</p></div><span>{visibleEvents.length} 条记录</span></div>
    {visibleEvents.length?visibleEvents.map(e=>{const a=person(e.authorId),p=e.placeId?location(e.placeId):undefined;return <article className="atlas-event" key={e.id}><div className="atlas-event-year">{yearLabel(e)}</div><div className="atlas-event-body"><div className="atlas-event-meta"><span>{a?.name}</span><span>{labels[e.kind]}</span>{p&&<button type="button" onClick={()=>choosePlace(p.id)}>{p.name}</button>}</div><h4>{e.title}</h4><p>{e.description}</p><div className="atlas-event-foot">{sourceLink(e.sourceId)}{eventReadings[e.id]&&<a href={atlasStarHref(eventReadings[e.id])}>读作品正文</a>}{a&&<button type="button" onClick={()=>chooseAuthor(a.id)}>查看作家资料</button>}</div></div></article>;})
     :<p className="atlas-empty">没有符合条件的时间记录。请放宽年份范围或更换筛选条件。</p>}</div>
   <aside className="atlas-detail-panel" ref={details}><span className="atlas-kicker">作家目录</span><h3>探索作家</h3><div className="atlas-author-list">{writers.map(a=><AuthorButton key={a.id} a={a} active={a.id===author?.id} onClick={chooseAuthor}/>)}</div>{author&&<div className="atlas-selected-author">{authorDetails(author)}</div>}</aside>
  </div>}
  {view==="map"&&country==="all"&&era==="all"&&fromYear===1500&&toYear===2026&&unmapped.length>0&&<section className="atlas-unmapped">
   <h3>暂无已核地点的精选阅读</h3><p>以下作品可以直接读正文，作家未加入地图点位。</p>
   <ul>{unmapped.map(a=><li key={a.author}><a href={atlasStarHref(a.author)}>{a.name}</a><a href={atlasStarHref(a.work)}>《{a.title}》</a></li>)}</ul>
  </section>}
  <details className="atlas-data-notes"><summary>资料来源、地图精度与数据说明</summary>
   <ul>{atlasDataNotes.slice(1).map(note=><li key={note}>{note}</li>)}
    <li>地图与时间轴收录已有来源的 {mapAuthors.length} 位作家及其经历，星图精选另有独立的收录范围。作品列在关联作家名下，作品出版地和故事发生地以具体记录为准。</li>
    <li>地区筛选按地点所在国家或地区，原作语种为独立筛选项。两种筛选都可用于跨地生活或工作的作家。</li>
    <li><a href="https://www.naturalearthdata.com/about/terms-of-use/">Natural Earth 公共领域底图</a> · 1:110m 海岸线</li>
   </ul>
   <div className="atlas-source-index">{mapSources.map(s=><p key={s.id}><a href={s.url} target="_blank" rel="noreferrer">{s.publisher} · {s.title}</a><small>{s.note}</small></p>)}</div>
  </details>
 </section>;
}
