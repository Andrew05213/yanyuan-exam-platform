"use client";
import { WorkspaceLink } from "../../components/workspace-links";
import {researchRequest} from "@/lib/research-session";
import {useEffect,useState} from "react";
import {ArrowRight,BookOpen,BrainCircuit,FileText,GraduationCap,Library,Network,RefreshCw} from "lucide-react";
import {trainingHref} from "./atlas/integration-links";
import "./cross-track-integration.css";
type Source={id:string;title:string;version:string;kind:"private"|"text"|"report";language?:string|null;author?:string|null;projectId?:string};
type RecommendationTag={tag:string;subject:string;uniqueWrong:number;observations:number;sources:{id:string;kind:string}[]};
type Material={id:string;title:string;href:string};
type Recommendation={tag:string;subject:string;uniqueWrong:number;materials:Material[];sources:{id:string;kind:string}[]};
type Project={id:string;title:string;status:string;revision:number;updatedAt:string};
type Training={id:string;kind:string;kindLabel:string;title:string;revision:number;updatedAt:string;schoolId:string;href:string};
type Reading={workId:string;title:string;revision:number;passageCount:number;href:string};
type Analysis={id:string;textId:string;revision:number;kind:string;createdAt:string;textTitle:string;href:string};
type Reference={id:string;title:string;authors:string[];year:string;status:string;updatedAt:string};
type PlanDay={day:string;version:string;updatedAt:string;href:string};
type Data={summary:{notes:number;texts:number;projects:number;reports:number;trainingRecords:number;mistakeRecords:number;studyPlanDays:number;readingWorks:number;analyses:number;references:number;knowledgeGraphUpdatedAt:string|null};sources:{notes:Source[];texts:Source[];reports:Source[]};recommendations:{tags:RecommendationTag[];resources:Recommendation[];evidence:string;truncated:boolean};projects:Project[];recentTraining:Training[];recentReading:Reading[];recentAnalyses:Analysis[];recentReferences:Reference[];recentPlanDays:PlanDay[];limits:{notes:boolean;texts:boolean;reports:boolean;projects:boolean;training:boolean}};
const date=(value:string)=>typeof value==="string"?value.slice(0,10):"";
const sourceLabel=(kind:Source["kind"])=>kind==="text"?"数字人文原文":kind==="report"?"研究报告":"私人笔记";
const sourceRows=(data:Data)=>[...data.sources.texts,...data.sources.notes,...data.sources.reports];
const evidenceHref=(kind:string,id:string)=>"/"+({packet:"#packet/",essay:"#essay/","error-set":"#mistake/"}[kind]||"#attempt/")+encodeURIComponent(id);
const evidenceLabel=(kind:string)=>kind==="error-set"?"错题档案":kind==="review-attempt"?"复习记录":"训练记录";
export function CrossTrackIntegration(){
 const [data,setData]=useState<Data|null>(null),[busy,setBusy]=useState(true),[error,setError]=useState(""),[reload,setReload]=useState(0);
 function refresh(){setBusy(true);setError("");setReload(value=>value+1);}
 useEffect(()=>{const controller=new AbortController();researchRequest("/api/integration",{cache:"no-store",credentials:"same-origin",signal:controller.signal}).then(async response=>{const body=await response.json() as {error?:string};if(!response.ok)throw Error(body.error||"暂时无法读取联动档案。");return body as Data;}).then(value=>{if(!controller.signal.aborted)setData(value);}).catch(reason=>{if(!controller.signal.aborted)setError(reason instanceof Error?reason.message:"暂时无法读取联动档案。");}).finally(()=>{if(!controller.signal.aborted)setBusy(false);});return()=>controller.abort();},[reload]);
 if(busy)return <section className="cross-track-integration"><p role="status">正在汇总本人学习与研究档案…</p></section>;
 if(error)return <section className="cross-track-integration"><div className="cti-message" role="alert">{error}<p><a href="/signin-with-chatgpt?return_to=%2Fliterature%23integration">登录学习账号</a> · <button type="button" onClick={refresh}>重新读取</button></p></div></section>;
 if(!data)return null;
 const summary=data.summary,resources=data.recommendations.resources;
 const mapped=(tag:RecommendationTag)=>resources.find(item=>item.tag===tag.tag&&item.subject===tag.subject),rows=sourceRows(data);
 return <section className="cross-track-integration">
  <header className="cti-heading"><div><span className="cti-eyebrow">WACHI AI · CROSS-TRACK WORKSPACE</span><h2>两条主线联动</h2><p>保送备考与数字人文各自独立运行；只在你选择并确认时，共享资料、知识与学习成果。</p></div><button type="button" className="cti-refresh" onClick={refresh}><RefreshCw size={16}/>刷新档案</button></header>
  <div className="cti-metrics" aria-label="个人知识档案统计"><article><BookOpen/><strong>{summary.notes}</strong><span>私人笔记</span></article><article><FileText/><strong>{summary.texts}</strong><span>数字人文文本</span></article><article><Library/><strong>{summary.projects}</strong><span>研究项目</span></article><article><GraduationCap/><strong>{summary.trainingRecords}</strong><span>学习档案</span></article><article><GraduationCap/><strong>{summary.mistakeRecords}</strong><span>错题档案</span></article><article><BookOpen/><strong>{summary.readingWorks}</strong><span>阅读记录</span></article><article><BrainCircuit/><strong>{summary.reports}</strong><span>研究报告</span></article><article><Network/><strong>{summary.studyPlanDays}</strong><span>学习计划日</span></article><article><FileText/><strong>{summary.analyses}</strong><span>文本分析成果</span></article><article><Library/><strong>{summary.references}</strong><span>学术文献</span></article></div>
  <div className="cti-grid">
   <article className="cti-panel cti-sources"><div className="cti-panel-heading"><div><span>6.1</span><h3>研究资料 → 训练材料</h3></div><a href="/literature#training-source">打开资料驱动出题 <ArrowRight size={15}/></a></div><p>从已保存的原文版本、私人笔记或归档研究报告中选择材料。跳转后仍需预览发送材料、确认模型调用、审阅题目并手动保存。</p>
    {rows.length?<div className="cti-source-list">{rows.map(source=><article className="cti-source" data-kind={source.kind} data-id={source.id} key={source.kind+":"+source.id}><div><strong>{source.title}</strong><small>{sourceLabel(source.kind)} · {source.language||"语种未标注"} · 版本 {source.version}</small>{source.author&&<small>作者：{source.author}</small>}</div><a className="cti-source-action" href={trainingHref(source.kind,source.id,source.version)}>用于训练 <ArrowRight size={14}/></a></article>)}</div>:<div className="cti-empty">目前没有可直接用于训练的已保存原文、笔记或报告。先在全球文学或数字人文工作区保存资料。</div>}
    {(data.limits.notes||data.limits.texts||data.limits.reports)&&<small className="cti-limit">当前仅显示最近一部分资料；可回到原模块查看完整档案。</small>}<p className="cti-privacy">私人资料不会自动发送给模型，也不会自动进入题库或研究社区。</p>
   </article>
   <article className="cti-panel"><div className="cti-panel-heading"><div><span>6.2</span><h3>训练结果 → 研究内容</h3></div><WorkspaceLink to="mistakes">查看错题库 <ArrowRight size={15}/></WorkspaceLink></div><p>只依据已保存的不同错题和明确维护的知识映射推荐资料，不根据一次答错推断兴趣或能力。</p>
    {data.recommendations.tags.length?<div className="cti-recommendations">{data.recommendations.tags.map(tag=>{const recommendation=mapped(tag);return <article key={tag.subject+":"+tag.tag}><div><strong>{tag.subject} · {tag.tag}</strong><small>{tag.uniqueWrong} 道不同错题 · {tag.observations} 次错误观察</small></div>{recommendation?.materials.length?<div className="cti-material-links">{recommendation.materials.map(material=><a href={material.href} key={material.id}>{material.title} <ArrowRight size={13}/></a>)}</div>:<small className="cti-unmapped">尚无明确资料映射，不作自动推荐。</small>}{tag.sources.length>0&&<div className="cti-evidence-links"><span>证据来源</span>{tag.sources.map(source=><a href={evidenceHref(source.kind,source.id)} key={source.kind+":"+source.id}>{evidenceLabel(source.kind)}</a>)}</div>}</article>;})}</div>:<div className="cti-empty">目前没有达到推荐条件的知识点。系统至少需要两道不同错题，并且必须存在明确的资料映射。</div>}
    {data.recommendations.truncated&&<small className="cti-limit">学习档案读取达到上限，本次推荐仅基于当前可见记录。</small>}
   </article>
   <article className="cti-panel"><div className="cti-panel-heading"><div><span>6.3</span><h3>跨模块知识关联</h3></div><WorkspaceLink to="knowledge-graph">打开私人知识图谱 <ArrowRight size={15}/></WorkspaceLink></div><p>统一图谱复用原始模块的数据，不复制笔记正文、作文内容、作答答案或原始文件。</p><ul className="cti-link-list"><li>作家与作品 ↔ 原文版本、译本和文学地图</li><li>笔记与文献 ↔ 研究项目、研究报告和证据</li><li>错题知识点 ↔ 已核验的文学专题与研习资料</li><li>训练记录 ↔ 学习计划、题库和原始试卷来源</li><li>数字人文文本 ↔ 分析结果、意象、主题和研究成果</li></ul><div className="cti-actions"><WorkspaceLink to="knowledge-graph">查看知识图谱</WorkspaceLink><a href="/humanities">进入数字人文</a><WorkspaceLink to="projects">进入研究项目</WorkspaceLink></div>{summary.knowledgeGraphUpdatedAt&&<small className="cti-limit">私人图谱最近保存：{date(summary.knowledgeGraphUpdatedAt)}</small>}</article>
   <article className="cti-panel"><div className="cti-panel-heading"><div><span>6.4</span><h3>统一个人知识档案</h3></div><WorkspaceLink to="saved">查看学习档案 <ArrowRight size={15}/></WorkspaceLink></div><p>集中查看两条主线的资料规模和最近项目；具体正文仍保留在原模块，权限也沿用原模块。</p><div className="cti-archive-columns"><div><h4>最近研究项目</h4>{data.projects.length?data.projects.slice(0,5).map(project=><a key={project.id} href={"/?openProject="+encodeURIComponent(project.id)+"#projects"}><strong>{project.title}</strong><small>{project.status==="archived"?"已归档":"进行中"} · {date(project.updatedAt)}</small></a>):<small>尚无研究项目。</small>}</div><div><h4>最近学习记录</h4>{data.recentTraining.length?data.recentTraining.slice(0,5).map(record=><a key={record.id} href={record.href}><strong>{record.title}</strong><small>{record.kindLabel} · {date(record.updatedAt)}</small></a>):<small>尚无学习档案。</small>}</div></div>
    <div className="cti-archive-columns">
     <div><h4>阅读历史</h4>{data.recentReading.length?data.recentReading.map(item=><a key={item.workId} href={item.href}><strong>{item.title}</strong><small>研习记录 v{item.revision} · 已保存 {item.passageCount} 段</small></a>):<small>尚无云端阅读记录。</small>}</div>
     <div><h4>文本分析成果</h4>{data.recentAnalyses.length?data.recentAnalyses.map(item=><a key={item.id} href={item.href}><strong>{item.textTitle}</strong><small>{item.kind} · 原文 v{item.revision} · {date(item.createdAt)}</small></a>):<small>尚无文本分析记录。</small>}</div>
     <div><h4>学术文献收藏</h4>{data.recentReferences.length?data.recentReferences.map(item=><WorkspaceLink key={item.id} to="references"><strong>{item.title}</strong><small>{item.authors.join("；")||"作者未录"} · {item.year||"年份未录"} · {item.status}</small></WorkspaceLink>):<small>尚未收藏学术文献。</small>}</div>
     <div><h4>学习计划</h4>{data.recentPlanDays.length?data.recentPlanDays.map(item=><a key={item.day} href={item.href}><strong>{item.day}</strong><small>计划版本 {item.version} · {date(item.updatedAt)}</small></a>):<small>尚无学习计划记录。</small>}</div>
    </div>{(data.limits.projects||data.limits.training)&&<small className="cti-limit">最近记录列表已截断，完整内容仍可在原模块访问。</small>}</article>
  </div>
  <footer className="cti-footer"><strong>6.5 · 完整工作流</strong><span>选择研究资料 → 预览并确认训练 → 审核题目 → 手动保存题库 → 完成训练 → 分析真实错题 → 推荐有明确关联的研习资料 → 回到研究工作台。</span></footer>
 </section>;
}
