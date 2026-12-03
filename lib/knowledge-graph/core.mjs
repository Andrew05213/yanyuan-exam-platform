export const types=["resource","author","era","topic","note","project","weakness","concept","reference","study_task","training","exam_source","question_set","research_run","dh_text","dh_analysis","dh_finding","dh_mapping","project_report","domain_entity"];
export const relations=["related_to","supports","contrasts","cites","defines"];
export const derivedRelations=["authored_by","classified_in","has_theme","note_on","tagged_with","project_note","observed_wrong_tag","reference_note","reference_project","task_source","task_evidence","training_resource","training_packet","review_parent","research_project","research_note","research_reference","training_import","dh_translated_by","dh_source","dh_confirmed","dh_correspondence","dh_finding_label","project_archived_report","catalog_entity","domain_relation","text_entity","project_entity","training_research_recommendation"];
export const blank=()=>({concepts:[],links:[],dismissed:[]});
const reject=(code)=>{throw new Error(code)};
const str=(v,max,required=true)=>{if(typeof v!=="string"||v.length>max||(required&&!v.trim()))reject("invalid_input");return v.trim()};
const label=v=>typeof v==="string"?v.normalize("NFC").trim().replace(/\s+/gu," ").slice(0,200):"";
export const key=(kind,...parts)=>kind+":"+JSON.stringify(parts);
const pair=(a,b)=>[a,b].sort();
const compare=(a,b)=>a.localeCompare(b,"zh-CN")|| (a<b?-1:a>b?1:0);
const validKey=v=>typeof v==="string"&&v.length>0&&v.length<=1600;
export function graph(input,state){
 const nodes=new Map(),edges=new Map(),groups=new Map();
 function add(kind,parts,title,version,source,detail="",href=""){
  title=label(title);if(!title)return null;
  const id=key(kind,...parts);if(!validKey(id))return null;
  if(!nodes.has(id))nodes.set(id,{id,kind,title,version:String(version??""),source,detail:String(detail??"").slice(0,kind==="concept"?1000:600),href});
  return id;
 }
 function edge(from,to,relation,source,details={}){
  if(!from||!to||from===to||!nodes.has(from)||!nodes.has(to))return;
  const id=key("derived",from,to,relation,...(details.citation?[details.kind,details.citation.id,details.year??"",details.note]:[]));edges.set(id,{id,from,to,relation,source,manual:false,stale:false,note:"",...details});
 }
 function topic(title,member,relation){
  const t=label(title);if(!t)return;
  const id=add("topic",[t],t,"","资料主题或笔记标签");
  edge(member,id,relation,"明确元数据字段");
  if(!groups.has(id))groups.set(id,new Set());groups.get(id).add(member);
 }
 for(const entity of input.domain?.entities??[]){
  add("domain_entity",[entity.id],entity.title,entity.version,"文学知识网络",entity.kind+" · "+entity.alias,entity.href);
 }
 for(const relation of input.domain?.relations??[]){
  edge(key("domain_entity",relation.from),key("domain_entity",relation.to),"domain_relation",relation.status,
   {kind:relation.type,citation:relation.citation,year:relation.year,note:relation.evidence,provenance:relation.type==="目录署名"?"catalog":/解读|阐释/.test(relation.status)?"interpretation":"curated"});
 }
 for(const r of input.resources){
  const id=add("resource",[r.id],r.title,r.version,"文学与研究资料",r.author+" · "+r.era,"/literature");
  const a=label(r.author),e=label(r.era);
  if(r.domainId)edge(id,key("domain_entity",r.domainId),"catalog_entity","以文学目录 ID 对齐");
  if(a&&!r.domainId)edge(id,add("author",[a],a,"","资料原始署名（未进行同名消歧）"),"authored_by","资料署名字段");
  if(a&&r.domainId&&state.links.some(l=>[l.from,l.to].includes(key("author",a))))add("author",[a],a,"","历史署名节点（已有私人关联）");
  if(e)edge(id,add("era",[e],e,"","资料时代分类"),"classified_in","资料时代字段");
  topic(r.theme,id,"has_theme");
 }
 for(const n of input.notes){
  const id=add("note",[n.id],n.title,n.revision,"本人有效笔记",n.discipline||"","/reading-notes#note/"+encodeURIComponent(n.id));
  if(n.workId)edge(id,key("resource",n.workId),"note_on","笔记所关联资料");
  for(const tag of [...new Set(String(n.tags??"").split(/[,，、;；\n]+/u).map(label).filter(Boolean))].slice(0,12))topic(tag,id,"tagged_with");
 }
 for(const p of input.projects){
  const id=add("project",[p.id],p.title,p.revision,"本人有效研究项目","","#projects");
  for(const domainId of p.domainIds??[])edge(id,key("domain_entity",domainId),"project_entity","本人添加至研究项目",{provenance:"user"});
  for(const n of p.noteIds)edge(id,key("note",n),"project_note","本人项目中的私人笔记关联");
 }
 for(const report of input.projectReports??[]){
  const id=add("project_report",[report.projectId,report.id],report.title,report.at,"本人研究项目归档",report.at.slice(0,10),"/?openProject="+encodeURIComponent(report.projectId)+"&openReport="+encodeURIComponent(report.id)+"#projects");
  edge(key("project",report.projectId),id,"project_archived_report","项目内已归档的带引用报告");
 }
 for(const w of input.weaknesses){
  const subject=label(w.subject),tag=label(w.tag);if(!tag||!subject||!Number.isSafeInteger(w.uniqueWrong)||w.uniqueWrong<1)continue;
  const id=add("weakness",[subject,tag],subject+" · "+tag,w.uniqueWrong+":"+w.lastSeen,"真实已保存错题统计",w.uniqueWrong+" 道不同历史错题；不等于当前掌握度","#mistakes");
  const t=add("topic",[tag],tag,"","知识点标签");
  edge(id,t,"observed_wrong_tag","已保存学习报告中的实际错题知识点");
 }
 // Explicitly connect only threshold-qualified weaknesses to curated, source-backed study material.
 for(const recommendation of input.studyReferences??[]){
  const subject=label(recommendation.subject),tag=label(recommendation.tag);
  if(!subject||!tag||!Number.isSafeInteger(recommendation.uniqueWrong)||recommendation.uniqueWrong<2)continue;
  const weakness=key("weakness",subject,tag);
  for(const material of Array.isArray(recommendation.materials)?recommendation.materials:[]){
   if(typeof material?.id!=="string"||! /^[A-Za-z0-9_-]{1,100}$/.test(material.id))continue;
   edge(weakness,key("resource",material.id),"training_research_recommendation","至少两道不同错题 + 明确维护的资料映射",{provenance:"curated",note:recommendation.uniqueWrong+" 道不同错题；关联资料来自已维护的知识映射"});
  }
 }
 for(const r of input.references??[]){
  const id=add("reference",[r.id],r.title,r.revision,"本人文献库（书目信息需核对）",r.authors.join("；")+" "+r.year,"#references");
  for(const tag of r.tags)topic(tag,id,"has_theme");
  for(const note of r.noteIds)edge(id,key("note",note),"reference_note","本人文献关联笔记");
  for(const project of r.projectIds)edge(id,key("project",project),"reference_project","本人文献关联研究项目");
 }
 for(const r of input.records??[]){
  add("training",[r.id],r.title,String(r.revision)+":"+r.updatedAt,"本人学习档案",r.kindLabel+" · "+r.schoolId+" · "+String(r.updatedAt??"").slice(0,10),r.href);
 }
 // Register all archives before linking records that may appear later in the query.
 for(const r of input.records??[]){
  const id=key("training",r.id);
  if(r.literatureWorkId)edge(id,key("resource",r.literatureWorkId),"training_resource","本人训练档案中的作品关联");
  const packetId=r.packetId||r.nestedPacketId;
  if(packetId&&packetId!==r.id)edge(id,key("training",packetId),"training_packet","本人训练档案中的组合关联");
  if(r.parentId)edge(id,key("training",r.parentId),"review_parent","复习档案中的原错题关联");
 }
 for(const t of input.studyTasks??[]){
  const id=add("study_task",[t.day,t.id],t.title,t.status+":"+String(t.minutes??""),"本人每日学习计划",t.day+" · "+t.kindLabel+" · "+t.statusLabel+" · "+(t.minutes===null?"时长未记":t.minutes+" 分钟"),"#today");
  if(t.kind==="note-review")edge(id,key("note",t.sourceId),"task_source","学习计划明确关联笔记");
  else if(t.kind==="error-review"||t.kind==="target-training")edge(id,key("training",t.sourceId),"task_source","学习计划明确关联训练档案");
  else if(t.kind==="project"){
   const match=/^([0-9a-f-]{36})_/.exec(t.sourceId);
   if(match)edge(id,key("project",match[1]),"task_source","学习计划明确关联研究项目里程碑");
  }
  if(t.evidenceId)edge(id,key("training",t.evidenceId),"task_evidence","学习计划中本人选择的完成凭据");
 }
 for(const x of input.examSources??[]){
  add("exam_source",[x.id],x.filename,x.revision+":"+x.updatedAt,"本人原始试卷",x.approved?"已逐题核对 · "+x.questionCount+" 题 · "+x.source:"待审核 · "+x.questionCount+" 题 · "+x.source,"/?openImport="+encodeURIComponent(x.id)+"#exam-imports");
 }
 for(const link of input.importLinks??[]){
  edge(key("training",link.recordId),key("exam_source",link.examId),"training_import","训练卷题目保留的原始试卷导入来源标识");
 }
 for(const x of input.questionSets??[]){
  add("question_set",[x.id],x.title,x.revision+":"+x.updatedAt,"本人个人题库",x.subject+" · "+x.section+" · "+x.difficulty+" · "+x.reviewStatus+" · "+x.questionCount+" 题","#studio");
 }
 for(const x of input.researchRuns??[]){
  const id=add("research_run",[x.id],x.title,x.version+":"+x.updatedAt,"本人 AI 深度研究",x.analysis?"已有分析 · "+x.selection.length+" 份材料":"尚未完成分析 · "+x.selection.length+" 份材料","/?openResearch="+encodeURIComponent(x.id)+"#deep-research");
  if(x.projectId)edge(id,key("project",x.projectId),"research_project","研究任务中明确选择的项目");
  for(const s of x.selection){
   if(s.kind==="private")edge(id,key("note",s.id),"research_note","研究任务中明确选择的私人笔记");
   else if(s.kind==="reference")edge(id,key("reference",s.id),"research_reference","研究任务中明确选择的私人文献");
  }
 }
 const dh=input.humanities;
 if(dh){
  const textKey=r=>key("dh_text",r.id,String(r.revision));
  const textHref=(r,p)=>"/humanities?id="+encodeURIComponent(r.id)+"&revision="+r.revision+(p?"&passage="+encodeURIComponent(p):"");
  const runHref=id=>"/humanities?run="+encodeURIComponent(id);
  const runs=new Map(dh.analyses.map(r=>[r.id,r]));
  for(const t of dh.texts){
   const id=add("dh_text",[t.id,String(t.revision)],t.title+" · v"+t.revision,t.digest,"本人数字人文文本版本",t.language+" · "+t.source,textHref(t));
   if(t.domainEntity)edge(id,key("domain_entity",t.domainEntity),"text_entity","本人在文本版本中选择的实体",{provenance:"user"});
   if(label(t.author))edge(id,add("author",[label(t.author)],t.author,"","原始署名字段（未消歧）"),"authored_by","本人填写的作者字段");
   if(label(t.translator))edge(id,add("author",[label(t.translator)],t.translator,"","原始署名字段（未消歧）"),"dh_translated_by","本人填写的译者字段");
   for(const tag of [...new Set(String(t.tags).split(/[,，、;；\n]+/u).map(label).filter(Boolean))].slice(0,12))topic(tag,id,"tagged_with");
  }
  for(const r of dh.analyses){
   if(!r.documents.length||r.documents.some(t=>!nodes.has(textKey(t))))continue;
   const id=add("dh_analysis",[r.id],r.title,r.id,"本人已保存的数字人文成果",r.kind==="comparison"?"本人选择的对照文本；不证明翻译出处":r.kind==="statistics"?"可复现统计":"个人解读记录",runHref(r.id));
   for(const t of r.documents)edge(id,textKey(t),"dh_source","分析保存时记录的原文 ID 与版本");
  }
  for(const f of dh.findings){
   const r=runs.get(f.run),parent=key("dh_analysis",f.run);
   if(!r||r.kind!=="literary-review"||!nodes.has(parent))continue;
   const id=add("dh_finding",[f.run,f.id],(f.kind==="theme"?"主题 · ":"意象 · ")+f.name,f.run,"本人确认的文学解读","该次历史解读；证据段落 "+f.passage,textHref({id:r.textId,revision:r.revision},f.passage));
   edge(parent,id,"dh_confirmed","个人解读中的已确认条目及段落定位");
   const tag=add("topic",["dh-finding",f.kind,label(f.name)],"个人"+(f.kind==="theme"?"主题":"意象")+"标签 · "+f.name,"","相同个人解读名称；不代表作品主题等同");
   edge(id,tag,"dh_finding_label","本人确认的解读名称；同名仅供比较");
   edge(id,textKey({id:r.textId,revision:r.revision}),"dh_source","该次确认的原文版本与引文段落");
  }
  for(const m of dh.mappings){
   const parent=key("dh_analysis",m.run);
   if(!nodes.has(parent)||!nodes.has(textKey(m.leftDoc))||!nodes.has(textKey(m.rightDoc)))continue;
   const id=add("dh_mapping",[m.run,m.index],m.left+" ↔ "+m.right,m.run,"本人填写的跨文本对应","词语在两侧原文真实出现；对应关系为个人判断，不证明同义",runHref(m.run));
   edge(parent,id,"dh_correspondence","已保存比较报告中的人工对应");
   edge(id,textKey(m.leftDoc),"dh_source","左侧对应词的原文版本");
   edge(id,textKey(m.rightDoc),"dh_source","右侧对应词的原文版本");
  }
 }
 for(const c of state.concepts)add("concept",[c.id],c.title,c.revision,"本人手工概念",c.description);
 const visibleLinks=[],inactive=[];
 for(const l of state.links){
  const a=nodes.get(l.from),b=nodes.get(l.to);
  if(!a||!b){inactive.push({id:l.id,relation:l.relation});continue;}
  visibleLinks.push({...l,manual:true,provenance:"user",source:l.suggestion?"人工确认同标签建议":"本人研究判断",stale:l.fromVersion!==a.version||l.toVersion!==b.version});
 }
 const existingPairs=new Set([...edges.values(),...visibleLinks].map(l=>key("pair",...pair(l.from,l.to))));
 const suggestions=[],dismissed=[];
 const seen=new Set();
 // Prioritize topics linked to a user note, so catalog-only suggestions cannot crowd them out.
 const noteGroup=items=>[...items].some(id=>nodes.get(id)?.kind==="note")?0:1;
 outer:for(const [topicId,items] of [...groups.entries()].sort((a,b)=>noteGroup(a[1])-noteGroup(b[1])||compare(a[0],b[0]))){
  const ns=[...items].filter(id=>nodes.has(id)).sort((a,b)=>(nodes.get(a).kind==="note"?0:1)-(nodes.get(b).kind==="note"?0:1)||compare(a,b)).slice(0,12);
  for(let i=0;i<ns.length;i++)for(let j=i+1;j<ns.length;j++){
   const [from,to]=pair(ns[i],ns[j]),id=key("suggestion",from,to);
   if(seen.has(id)||existingPairs.has(key("pair",from,to)))continue;
   seen.add(id);const s={id,from,to,topicId,reason:"共同明确标签："+nodes.get(topicId).title};
   (state.dismissed.includes(id)?dismissed:suggestions).push(s);
   if(suggestions.length+dismissed.length>=240)break outer;
  }
 }
 return {nodes:[...nodes.values()].sort((a,b)=>compare(a.title,b.title)||compare(a.id,b.id)),edges:[...edges.values(),...visibleLinks],suggestions:suggestions.slice(0,240),dismissed:dismissed.slice(0,240),inactive,limitedSuggestions:suggestions.length+dismissed.length>=240||[...groups.values()].some(g=>g.size>12)};
}
export function pageGraph(g,{q="",kind="",offset=0,focus="",relation="",edgeOffset=0,suggestionOffset=0}={}){
 const term=str(q,200,false).normalize("NFC").toLowerCase();
 if(kind&&!types.includes(kind)||relation&&![...relations,...derivedRelations].includes(relation)||![offset,edgeOffset,suggestionOffset].every(v=>Number.isInteger(v)&&v>=0&&v<=50000)||!validKey(focus||"none"))reject("invalid_input");
 const matches=g.nodes.filter(n=>(!kind||kind===n.kind)&&(!term||(n.title+" "+n.detail).normalize("NFC").toLowerCase().includes(term)));
 const map=new Map(g.nodes.map(n=>[n.id,n])),node=focus?map.get(focus):null;
 if(focus&&!node)reject("not_found");
 const linked=node?g.edges.filter(e=>(e.from===node.id||e.to===node.id)&&(!relation||e.relation===relation)):[];
 const list=linked.slice(edgeOffset,edgeOffset+16),neighbors=[...new Set(list.map(e=>e.from===focus?e.to:e.from))].map(id=>map.get(id));
 const enrich=s=>({...s,fromTitle:map.get(s.from)?.title,toTitle:map.get(s.to)?.title});
 return {nodes:matches.slice(offset,offset+40),total:matches.length,nodeCount:g.nodes.length,edgeCount:g.edges.length,nextOffset:offset+40<matches.length?offset+40:null,focus:node?{node,edges:list,neighbors,total:linked.length,nextOffset:edgeOffset+16<linked.length?edgeOffset+16:null}:null,suggestions:g.suggestions.slice(suggestionOffset,suggestionOffset+12).map(enrich),dismissed:g.dismissed.slice(suggestionOffset,suggestionOffset+12).map(enrich),suggestionTotal:g.suggestions.length,dismissedTotal:g.dismissed.length,nextSuggestionOffset:suggestionOffset+12<Math.max(g.suggestions.length,g.dismissed.length)?suggestionOffset+12:null,inactive:g.inactive,limitedSuggestions:g.limitedSuggestions};
}
export function mutate(state,g,b,newId,now){
 if(!b||typeof b!=="object")reject("invalid_input");
 const next=JSON.parse(JSON.stringify(state)),map=new Map(g.nodes.map(n=>[n.id,n]));
 const node=id=>{if(!validKey(id)||!map.has(id))reject("not_found");return map.get(id)};
 const find=(arr,id)=>{const i=arr.findIndex(x=>x.id===id);if(i<0)reject("not_found");return i};
 const action=b.action;
 if(action==="concept-create"){
  if(next.concepts.length>=200)reject("limit");
  next.concepts.push({id:newId,title:str(b.title,200),description:str(b.description??"",1000,false),revision:1,createdAt:now,updatedAt:now});
 }else if(action==="concept-update"||action==="concept-delete"){
  const i=find(next.concepts,b.id),c=next.concepts[i];
  if(action==="concept-delete"){next.concepts.splice(i,1);const k=key("concept",c.id);next.links=next.links.filter(l=>l.from!==k&&l.to!==k);}
  else next.concepts[i]={...c,title:str(b.title,200),description:str(b.description??"",1000,false),revision:c.revision+1,updatedAt:now};
 }else if(action==="link-delete"){
  next.links.splice(find(next.links,b.id),1);
 }else if(action==="link-create"||action==="link-update"||action==="suggestion-confirm"){
  const i=action==="link-update"?find(next.links,b.id):-1,old=i<0?null:next.links[i];
  let from=b.from,to=b.to,relation=b.relation,note=b.note??"",suggestion=false;
  if(action==="suggestion-confirm"){
   const s=g.suggestions.find(s=>s.id===b.id);
   if(!s){if(next.links.some(l=>l.suggestionId===b.id))return next;reject("not_found");}
   from=s.from;to=s.to;relation="related_to";note=s.reason;suggestion=true;
  }
  if(!relations.includes(relation)||from===to)reject("invalid_input");
  if(relation==="related_to")[from,to]=pair(from,to);
  const a=node(from),z=node(to),description=str(note,1000,relation==="cites");
  if(next.links.some((l,j)=>j!==i&&l.from===from&&l.to===to&&l.relation===relation))reject("duplicate");
  if(i<0&&next.links.length>=400)reject("limit");
  const value={id:old?.id??newId,from,to,relation,note:description,fromVersion:a.version,toVersion:z.version,createdAt:old?.createdAt??now,updatedAt:now,suggestion:action==="link-update"?false:suggestion,suggestionId:old?.suggestionId??(suggestion?b.id:null)};
  if(i<0)next.links.push(value);else next.links[i]=value;
 }else if(action==="suggestion-dismiss"||action==="suggestion-restore"){
  if(action==="suggestion-dismiss"){
   if(!g.suggestions.some(s=>s.id===b.id))reject("not_found");
   if(next.dismissed.length>=400)reject("limit");if(!next.dismissed.includes(b.id))next.dismissed.push(b.id);
  }else{const i=next.dismissed.indexOf(b.id);if(i<0)reject("not_found");next.dismissed.splice(i,1);}
 }else reject("invalid_input");
 return next;
}
