import {storage} from "../../db/store";
import {entities} from "../../app/literature/atlas/network";
import {catalogWorks} from "../../app/literature/atlas/identity";
import {detectLanguage,languages} from "../humanities/statistics";

const normalize=(value:string)=>value.normalize("NFKC").toLowerCase().replace(/\s+/g," ").trim();
const evidence=(name:string,heading:string,opening:string)=>{
 const token=normalize(name);
 if(token.length<2)return 0;
 if(heading.includes(token))return 4;
 return opening.includes(token)?1:0;
};
const scored=<T>(rows:T[],score:(row:T)=>number)=>rows.map(row=>({row,score:score(row)}))
 .filter(x=>x.score>0).sort((a,b)=>b.score-a.score).slice(0,6);
type Match={id:string;title:string;reason:string};
type CandidateRow={id:string;title:string;tags?:string;workId?:string};
export type Suggestions={language:{id:keyof typeof languages;title:string};authors:Match[];works:Match[];themes:string[];notes:Match[];projects:Match[]};

export async function suggestAssociations(db:ReturnType<typeof storage>,owner:string,title:string,body:string,filename:string,author:string):Promise<Suggestions>{
 const heading=normalize([title,filename,author,body.split(/\r?\n/).slice(0,3).join(" ").slice(0,240)].join(" ")),opening=normalize(body.slice(0,12000));
 const rank=(term:string)=>evidence(term,heading,opening);
 const matchedWorks=scored(catalogWorks,({work})=>Math.max(rank(work.title),rank(work.originalTitle??"")));
 const authors=scored(entities.filter(e=>e.kind==="作家"),e=>Math.max(...[e.name,...e.alias.split(" · ")].map(rank)));
 const works=matchedWorks.map(({row,score})=>({id:row.id,title:row.work.title,reason:score>=4?"文件名或开头匹配":"正文包含作品名"}));
 const matchedWorkIds=new Set(matchedWorks.map(({row})=>row.work.id));
 const themes=[...new Set([...matchedWorks.flatMap(({row})=>row.work.theme.split(/[、，；与]/u).map(x=>x.trim())),...["翻译","叙事","意象","现代主义","记忆","文化","战争","物哀","和歌","生态","语法"].filter(rank)])].filter(x=>x.length>=2&&x.length<=20).slice(0,8);
 const [notes,projects]=await Promise.all([
  db.prepare("SELECT id,title,work_id AS workId,tags FROM entries WHERE user_id=? AND folder='active' ORDER BY updated_at DESC,id LIMIT 200").bind(owner).all<CandidateRow>(),
  db.prepare("SELECT id,json_extract(payload,'$.title') AS title,json_extract(payload,'$.workbench.theme') AS tags FROM research_projects WHERE owner_id=? AND status='active' ORDER BY updated_at DESC,id LIMIT 50").bind(owner).all<CandidateRow>(),
 ]);
 const rankPrivate=(row:CandidateRow)=>{
  if(row.workId&&matchedWorkIds.has(row.workId))return 5;
  if(typeof row.title!=="string")return 0;
  const labels=(row.tags??"").split(/[、，,；;\s]+/u);
  return rank(row.title)+Math.min(3,labels.filter(label=>themes.includes(label)||rank(label)>=4).length);
 };
 const matches=(rows:CandidateRow[])=>scored(rows,rankPrivate).map(({row})=>({id:row.id,title:row.title,reason:row.workId&&matchedWorkIds.has(row.workId)?"已关联同一作品":"标题或主题重合"}));
 const language=detectLanguage(body);
 return {language:{id:language,title:languages[language]},authors:authors.map(({row,score})=>({id:row.id,title:row.name,reason:score>=4?"文件名或开头匹配":"正文包含作者名"})),works,themes,notes:matches(notes.results),projects:matches(projects.results)};
}
