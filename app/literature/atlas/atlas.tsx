"use client";
import {entityHref,graphHref} from "./identity";
import {useEffect,useMemo,useState} from "react";
import {atlasAuthors,atlasEvents,atlasLanguages,atlasPlaces,atlasSources,atlasDataNotes,type AtlasAuthor,type AtlasPlace,type AtlasEvent} from "./data";
type View="map"|"timeline";
const land:number[][][]=[
[[-168,70],[-150,72],[-132,65],[-125,55],[-130,48],[-123,42],[-117,32],[-105,25],[-97,18],[-84,22],[-80,30],[-67,45],[-55,52],[-62,59],[-82,63],[-96,72],[-120,74],[-145,72]],
[[-82,12],[-70,10],[-60,5],[-50,-5],[-44,-20],[-52,-35],[-68,-55],[-75,-38],[-79,-12]],
[[-12,36],[-5,44],[4,50],[12,56],[25,60],[35,68],[54,70],[70,62],[92,72],[118,66],[145,60],[166,55],[158,45],[142,40],[132,30],[120,20],[106,10],[90,8],[76,18],[63,25],[50,29],[42,39],[30,35],[20,40],[10,36],[0,38]],
[[-17,36],[5,37],[31,31],[43,12],[39,-5],[30,-20],[20,-35],[10,-34],[-2,-10],[-11,10]],
[[112,-11],[130,-10],[145,-15],[154,-28],[145,-40],[130,-43],[115,-34]],
[[-52,82],[-25,78],[-20,68],[-40,58],[-52,65]],
[[47,-13],[51,-16],[50,-25],[46,-24]]
];
const project=(lon:number,lat:number)=>({x:(lon+180)/360*1000,y:(90-lat)/180*500});
const polygonPoints=(points:number[][])=>points.map(([lon,lat])=>{const p=project(lon,lat);return p.x.toFixed(1)+","+p.y.toFixed(1);}).join(" ");
const labels:Record<AtlasEvent["kind"],string>={life:"生平",work:"作品",travel:"迁徙与旅行",award:"荣誉"};
const precision:Record<AtlasPlace["precision"],string>={city:"城市",village:"村庄",region:"区域",estate:"庄园"};
const source=(id:string)=>atlasSources.find(s=>s.id===id);
const person=(id:string)=>atlasAuthors.find(a=>a.id===id);
const location=(id:string)=>atlasPlaces.find(p=>p.id===id);
const sourceLink=(id:string)=>{const s=source(id);return s?<a href={s.url} target="_blank" rel="noreferrer">{s.publisher} · {s.title}</a>:null;};
const yearLabel=(e:AtlasEvent)=>(e.approximate?"约 ":"")+e.year+(e.endYear?"—"+e.endYear:"");
const periodLabel=(l:AtlasAuthor["locations"][number])=>l.startYear&&l.endYear?l.startYear+"—"+l.endYear:l.startYear?String(l.startYear):"";
function AuthorButton({a,onClick}:{a:AtlasAuthor;onClick:(id:string)=>void}){const p=location(a.birthPlaceId);return <button type="button" className="atlas-author-chip" onClick={()=>onClick(a.id)}><span className="atlas-author-name">{a.name}</span><span>{atlasLanguages.find(l=>l.id===a.language)?.label} · {a.birthYear}—{a.deathYear}</span><small>{p?.name}</small></button>;}
export function LiteraryAtlas(){
 const [view,setView]=useState<View>("map"),[language,setLanguage]=useState("all"),[query,setQuery]=useState(""),[kind,setKind]=useState("all"),[fromYear,setFromYear]=useState(1500),[toYear,setToYear]=useState(2026),[selectedPlace,setSelectedPlace]=useState("beijing"),[selectedAuthor,setSelectedAuthor]=useState("");
 useEffect(()=>{const place=new URLSearchParams(window.location.search).get("place");if(place&&location(place))setSelectedPlace(place);},[]);
 const q=query.trim().toLocaleLowerCase();
 const writers=useMemo(()=>atlasAuthors.filter(a=>(language==="all"||a.language===language)&&(!q||[a.name,a.originalName,a.period,a.summary].join(" ").toLocaleLowerCase().includes(q))),[language,q]);
 const writerIds=new Set(writers.map(a=>a.id));
 const visibleEvents=useMemo(()=>atlasEvents.filter(e=>writerIds.has(e.authorId)&&e.year<=toYear&&(e.endYear??e.year)>=fromYear&&(kind==="all"||kind===e.kind)&&(!q||[e.title,e.description,person(e.authorId)?.name??""].join(" ").toLocaleLowerCase().includes(q))).sort((a,b)=>a.year-b.year||a.id.localeCompare(b.id)),[writers,fromYear,toYear,kind,q]);
 const visiblePlaces=atlasPlaces.filter(p=>writers.some(a=>a.locations.some(l=>l.placeId===p.id&&(l.startYear===undefined||l.startYear<=toYear)&&(l.endYear===undefined||l.endYear>=fromYear)))&&(!q||[p.name,p.localName??"",p.country].join(" ").toLocaleLowerCase().includes(q)||visibleEvents.some(e=>e.placeId===p.id)));
 const place=selectedPlace?location(selectedPlace):undefined,author=selectedAuthor?person(selectedAuthor):undefined;
 const placeLinks=place?writers.flatMap(a=>a.locations.filter(l=>l.placeId===place.id).map(l=>({a,l}))):[];
 const choosePlace=(id:string)=>{setSelectedPlace(id);setSelectedAuthor("");};
 const chooseAuthor=(id:string)=>{setSelectedAuthor(id);setSelectedPlace("");};
 return <section className="literary-atlas" aria-labelledby="atlas-title">
 <header className="atlas-heading"><div><span className="atlas-kicker">阶段 4.1 · 全球文学地理与时间</span><h2 id="atlas-title">文学地图与作家时间轴</h2><p>从作家生活过的地方与作品出现的年代，探索文学如何连接不同城市、时代和语言。</p></div><div className="atlas-view-switch" role="group" aria-label="选择探索方式"><button type="button" aria-pressed={view==="map"} onClick={()=>setView("map")}>文学地图</button><button type="button" aria-pressed={view==="timeline"} onClick={()=>setView("timeline")}>作家时间轴</button></div></header>
 <div className="atlas-filters">
 <label>原作语种<select value={language} onChange={e=>setLanguage(e.target.value)}><option value="all">全部重点语种</option>{atlasLanguages.map(l=><option key={l.id} value={l.id}>{l.label} · {l.native}</option>)}</select></label>
 <label className="atlas-search">搜索作家、地点或作品<input value={query} onChange={e=>setQuery(e.target.value)} placeholder="例如：鲁迅、Prague、Snow Country"/></label>
 <label>事件类型<select value={kind} onChange={e=>setKind(e.target.value)}><option value="all">全部事件</option><option value="life">生平</option><option value="work">作品</option><option value="travel">迁徙与旅行</option><option value="award">荣誉</option></select></label>
 <label>起始年份<input type="number" min="1500" max="2026" value={fromYear} onChange={e=>setFromYear(Math.max(1500,Math.min(2026,Number(e.target.value)||1500)))}/></label>
 <label>结束年份<input type="number" min="1500" max="2026" value={toYear} onChange={e=>setToYear(Math.max(1500,Math.min(2026,Number(e.target.value)||2026)))}/></label>
 <button type="button" className="atlas-reset" onClick={()=>{setLanguage("all");setQuery("");setKind("all");setFromYear(1500);setToYear(2026);}}>重置筛选</button>
 </div>
 {fromYear>toYear&&<p className="atlas-warning" role="alert">起始年份不能晚于结束年份，请调整筛选范围。</p>}
 <div className="atlas-stats"><span><strong>{writers.length}</strong> 位作家</span><span><strong>{visiblePlaces.length}</strong> 个地点</span><span><strong>{visibleEvents.length}</strong> 条时间记录</span><span>七种重点语言</span></div>
 {view==="map"?<div className="atlas-map-layout">
 <div className="atlas-map-panel"><div className="atlas-map-title"><div><h3>全球文学地图</h3><p>点击地点标记，查看与作家相关的经历</p></div><span>城市 / 区域级示意</span></div>
 <div className="atlas-map-scroll"><svg className="atlas-world-map" viewBox="0 0 1000 500" role="group" aria-label="全球文学地点分布图"><rect width="1000" height="500" rx="8" className="atlas-map-water"/>
 {Array.from({length:11},(_,i)=><line key={"lat"+i} x1="0" x2="1000" y1={i*50} y2={i*50} className="atlas-map-grid"/>)}{Array.from({length:13},(_,i)=><line key={"lon"+i} y1="0" y2="500" x1={i*1000/12} x2={i*1000/12} className="atlas-map-grid"/>)}{land.map((points,i)=><polygon key={i} points={polygonPoints(points)} className="atlas-map-land"/>)}
 {visiblePlaces.map(p=>{const pos=project(p.lon,p.lat),count=writers.filter(a=>a.locations.some(l=>l.placeId===p.id)).length,active=selectedPlace===p.id;return <g key={p.id} role="button" tabIndex={0} aria-label={p.name+"，关联"+count+"位作家"} aria-pressed={active} onClick={()=>choosePlace(p.id)} onKeyDown={e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();choosePlace(p.id);}}} className={"atlas-map-marker"+(active?" is-active":"")}><circle cx={pos.x} cy={pos.y} r={active?9:6}/><circle cx={pos.x} cy={pos.y} r={active?16:11} className="atlas-map-marker-halo"/><title>{p.name} · {p.country}</title></g>;})}
 {place&&(()=>{const pos=project(place.lon,place.lat);return <text x={Math.min(930,Math.max(10,pos.x+12))} y={Math.max(20,pos.y-12)} className="atlas-map-label">{place.name}</text>;})()}
 </svg></div><p className="atlas-map-note">地图采用简化世界轮廓与城市级代表坐标。标记用于帮助理解地点分布，不代表具体故居、历史边界或精确旅行路线。</p>
 <div className="atlas-place-list" aria-label="地点列表">{visiblePlaces.map(p=><button key={p.id} type="button" aria-pressed={selectedPlace===p.id} onClick={()=>choosePlace(p.id)}>{p.name}<small>{p.country}</small></button>)}</div></div>
 <aside className="atlas-detail-panel">{place?<><span className="atlas-kicker">地点资料 · {precision[place.precision]}</span><h3>{place.name}</h3><p className="atlas-native">{place.localName} · {place.country}</p><p>{place.note}</p><p><a href={entityHref("place:"+place.id)}>查看地点、人物与来源</a> · <a href={graphHref("place:"+place.id)}>在知识图谱中关联笔记及文献</a></p><h4>关联经历</h4>{placeLinks.length?placeLinks.map(({a,l})=><article className="atlas-link-record" key={a.id+"-"+l.role}><button type="button" onClick={()=>chooseAuthor(a.id)}>{a.name}</button><span>{l.role}{periodLabel(l)?" · "+periodLabel(l):""}</span><p>{l.note}</p>{sourceLink(l.sourceId)}</article>):<p className="atlas-muted">当前筛选条件下没有关联经历。</p>}</>:author?<><span className="atlas-kicker">作家资料 · {atlasLanguages.find(l=>l.id===author.language)?.label}</span><h3>{author.name}</h3><p className="atlas-native">{author.originalName} · {author.birthYear}—{author.deathYear}</p><p>{author.summary}</p><a href={"/literature?"+new URLSearchParams({entity:"author:"+author.id})+"#relations"}>查看作家与作品关系</a><h4>生平地点</h4>{author.locations.map((l,i)=>{const p=location(l.placeId);return <article className="atlas-link-record" key={l.placeId+"-"+i}><button type="button" onClick={()=>choosePlace(l.placeId)}>{p?.name??l.placeId}</button><span>{l.role}{periodLabel(l)?" · "+periodLabel(l):""}</span><p>{l.note}</p>{sourceLink(l.sourceId)}</article>;})}<h4>人物资料来源</h4>{author.sourceIds.map(id=><p key={id} className="atlas-source-line">{sourceLink(id)}</p>)}</>:<><span className="atlas-kicker">开始探索</span><h3>选择一个地点或作家</h3><p>地图上的圆点代表资料中出现过的城市、村庄或区域。点击后可查看对应经历及来源。</p></>}</aside>
 </div>:<div className="atlas-timeline-layout"><div className="atlas-timeline"><div className="atlas-map-title"><div><h3>作家与作品时间轴</h3><p>按年份排列生平、迁徙、作品与荣誉记录</p></div><span>{visibleEvents.length} 条记录</span></div>
 {visibleEvents.length?visibleEvents.map(e=>{const a=person(e.authorId),p=e.placeId?location(e.placeId):undefined;return <article className="atlas-event" key={e.id}><div className="atlas-event-year">{yearLabel(e)}</div><div className="atlas-event-body"><div className="atlas-event-meta"><span>{a?.name}</span><span>{labels[e.kind]}</span>{p&&<button type="button" onClick={()=>choosePlace(p.id)}>{p.name}</button>}</div><h4>{e.title}</h4><p>{e.description}</p><div className="atlas-event-foot">{sourceLink(e.sourceId)}{a&&<button type="button" onClick={()=>chooseAuthor(a.id)}>查看作家资料</button>}</div></div></article>;})
 :<p className="atlas-empty">没有符合条件的时间记录。请放宽年份范围或更换筛选条件。</p>}</div>
 <aside className="atlas-detail-panel"><span className="atlas-kicker">作家目录</span><h3>探索作家</h3><p>选择一位作家，查看其生平地点和资料来源。</p><div className="atlas-author-list">{writers.map(a=><AuthorButton key={a.id} a={a} onClick={chooseAuthor}/>)}</div>{author&&<div className="atlas-selected-author"><h4>{author.name}</h4><p>{author.summary}</p><a href={"/literature?"+new URLSearchParams({entity:"author:"+author.id})+"#relations"}>查看作家与作品关系</a><p>{author.birthYear}—{author.deathYear} · {atlasLanguages.find(l=>l.id===author.language)?.label}</p>{author.sourceIds.map(id=><p key={id}>{sourceLink(id)}</p>)}</div>}</aside></div>}
 <details className="atlas-data-notes"><summary>资料来源、地图精度与数据说明</summary><ul>{atlasDataNotes.map(note=><li key={note}>{note}</li>)}</ul><div className="atlas-source-index">{atlasSources.map(s=><p key={s.id}><a href={s.url} target="_blank" rel="noreferrer">{s.publisher} · {s.title}</a><small>{s.note}</small></p>)}</div></details>
 <p className="atlas-next-stage">本模块属于阶段4.1。文学人物关系、思想传播和跨文化影响关系将在阶段4.2与4.3继续建设，不在本页自动推断。</p>
 </section>;
}
