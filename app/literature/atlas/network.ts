import {atlasAuthors,atlasPlaces,atlasEvents,atlasSources} from "./data.ts";
export type Kind="作家"|"作品"|"人物"|"地点"|"思想"|"事件"|"流派"|"机构";
export type Entity={id:string;name:string;kind:Kind;alias:string;country:string};
export const entities:Entity[]=[];
export const relations:{from:string;to:string;type:string;source:string;evidence:string;year?:number;status:string}[]=[];
export const sources=atlasSources.map(s=>({...s,locator:s.note,language:"见原资料",year:"未载",editor:s.publisher}));
export const definitions:Record<string,string>={创作:"作者创作作品",翻译:"译者完成指定译本",改编:"以已有作品为基础创作新作",师承:"文献记载的直接教习",交往:"有记录的人际接触",论争:"针对明确议题的公开争论",思想影响:"有传播与接受证据的观念影响",文学影响:"有文献依据的文学接受",引用:"作品明确引用其他作品",参与:"参与事件或运动",发生地:"作品叙事空间",所属作品:"人物出现于作品",思想关联:"有来源的思想解读",经历地点:"作家在当地的经历",作序:"为指定版本撰写序言",出版:"机构出版指定版本"};
function node(id:string,name:string,kind:Kind,alias="",country=""){entities.push({id,name,kind,alias,country});}
function edge(from:string,to:string,type:string,source:string,evidence:string,year?:number,status="有资料支持，待复核"){relations.push({from,to,type,source,evidence,year,status});}
for(const p of atlasPlaces)node("place:"+p.id,p.name,"地点",p.localName,p.country);
for(const a of atlasAuthors){
 const id="author:"+a.id;node(id,a.name,"作家",a.originalName);
 for(const l of a.locations)edge(id,"place:"+l.placeId,"经历地点",l.sourceId,l.role+" · "+l.note,l.startYear);
}
for(const e of atlasEvents){
 const author="author:"+e.authorId;node("event:"+e.id,e.title,"事件");
 edge(author,"event:"+e.id,"参与",e.sourceId,e.description,e.year);
 const work=e.kind==="work"&&e.title.match(/《([^》]+)》/);
 if(work){const id="work:"+e.authorId+":"+work[1];if(!entities.some(n=>n.id===id))node(id,work[1],"作品");edge(author,id,"创作",e.sourceId,e.title+" · "+e.description,e.year);}
}
sources.push({id:"song-offerings",title:"Gitanjali (Song Offerings)",publisher:"Macmillan",editor:"Rabindranath Tagore；序 W. B. Yeats",year:"1913",language:"en",url:"https://en.wikisource.org/wiki/Gitanjali",note:"题名页与前版说明",locator:"Title page / edition notice"});
node("author:tagore","泰戈尔","作家","Rabindranath Tagore","印度");node("author:yeats","叶芝","作家","W. B. Yeats","爱尔兰");
node("work:song-offerings","吉檀迦利（英语选译本）","作品","Gitanjali Song Offerings");
node("org:india-society","印度学会","机构","India Society","英国");
edge("author:tagore","work:song-offerings","翻译","song-offerings","made by the author",1912,"题名页证实");
edge("author:yeats","work:song-offerings","作序","song-offerings","with an introduction by W. B. Yeats",1912,"题名页证实");
edge("org:india-society","work:song-offerings","出版","song-offerings","Formerly issued (1912) in a limited Edition by the India Society",1912,"版本说明证实");
const byId=new Map(entities.map(n=>[n.id,n]));
export function queryNetwork(q:URLSearchParams){
 const lookup=q.get("search");
 if(lookup!==null){const needle=lookup.normalize("NFKC").toLowerCase(),hits=entities.filter(n=>(n.name+" "+n.alias).normalize("NFKC").toLowerCase().includes(needle)&&(!q.get("country")||n.country===q.get("country")));const page=Math.max(0,Number(q.get("page"))||0);return {nodes:hits.slice(page*30,page*30+30),total:hits.length};}
 const start=q.get("id")||"author:tagore",end=q.get("target");
 if(!byId.has(start)||end&&!byId.has(end))throw Error("实体不存在");
 const edges=relations.filter(e=>(!q.get("type")||q.get("type")===e.type)&&(!q.get("since")||e.year!==undefined&&e.year>=Number(q.get("since"))));
 const seen=new Set([start]),queue=[{id:start,path:[] as typeof relations}],found=edges.filter(e=>e.from===start||e.to===start);
 let path:typeof relations=[];
 if(end)for(let i=0;i<queue.length;i++){const cur=queue[i];if(cur.id===end){path=cur.path;break;}if(cur.path.length>=6)continue;for(const e of edges){const next=e.from===cur.id?e.to:e.to===cur.id?e.from:"";if(next&&!seen.has(next)){seen.add(next);queue.push({id:next,path:[...cur.path,e]});}}}
 const offset=Math.max(0,Number(q.get("page"))||0)*20;
 const selected=end?path:found.slice(offset,offset+20);
 return {focus:byId.get(start),total:end?path.length:found.length,edges:selected.map(e=>({...e,left:byId.get(e.from),right:byId.get(e.to),definition:definitions[e.type],citation:sources.find(s=>s.id===e.source)}))};
}
