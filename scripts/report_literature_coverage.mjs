import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {entities,relations} from "../app/literature/atlas/network.ts";

// Region is a separate axis. These four legacy records lack a region field;
// their literary context is documented in docs/literature-coverage-10000.md.
const legacySpanish=new Map([
 ["work:cervantes:堂吉诃德","西班牙"],
 ["work:catalog:world_es-lorca","西班牙"],
 ["work:catalog:world_es-ficciones","拉美"],
 ["work:catalog:world_es-soledad","拉美"],
]);
const key=r=>JSON.stringify([r.from,r.type,r.to]);
const isEditorial=r=>["导读节点","主题对读"].includes(r.type);
const isPending=r=>r.type==="目录署名"||r.status.includes("待复核");
const eligible=rows=>new Map(rows.filter(r=>!isEditorial(r)&&!isPending(r)&&r.status!=="合成压测记录").map(r=>[key(r),r]));
const by=(data,classify)=>Object.fromEntries([...Map.groupBy(data,classify)].map(([k,v])=>[k,v.length]));
const language=w=>w.originalLanguage??"und";
const crossTypes=new Set(["译自","译本版本","译本书目"]);
const categories=new Map([
 ["创作","作者或选编署名"],["传统署名","作者或选编署名"],["编纂","作者或选编署名"],
 ["翻译","具名译者署名"],["译自","译本与原作"],["主要参考译本","参考或中介译本"],
 ["版本收录","版本与收录"],["数字化底本","版本与收录"],["版本依据","版本与收录"],
 ["译本版本","版本与收录"],["译本书目","版本与收录"],
 ["底本出版","出版机构与地点"],["数字版发行","出版机构与地点"],["出版地","出版机构与地点"],
 ["结集收录","篇目与结集"],
]);
function catalog(nodes,edges){
 const known=eligible(edges),works=nodes.filter(n=>n.kind==="作品");
 const groups=Map.groupBy(works,language);
 const summary={};
 for(const [lang,items] of [...groups].sort((a,b)=>b[1].length-a[1].length||a[0].localeCompare(b[0]))){
  const ids=new Set(items.map(work=>work.id));
  const bridges=[...known.values()].filter(r=>crossTypes.has(r.type)&&(r.type==="译本书目"?ids.has(r.from):ids.has(r.to)));
  summary[lang]={works:items.length,genres:by(items,n=>n.genre??"体裁字段未标"),
   worksWithExplicitTranslation:new Set(bridges.map(r=>r.type==="译本书目"?r.from:r.to)).size,
   translationWitnesses:by(bridges,r=>r.type)};
 }
 return {
  works:works.length,entities:by(nodes,n=>n.kind),
  relations:{eligible:known.size,duplicateEvidence:edges.length-edges.filter(isPending).length-edges.filter(isEditorial).length
   -edges.filter(r=>r.status==="合成压测记录").length-known.size,editorial:edges.filter(isEditorial).length,
   pending:edges.filter(isPending).length,synthetic:edges.filter(r=>r.status==="合成压测记录").length},
  spanishRegions:by(works.filter(w=>language(w)==="es"),w=>legacySpanish.get(w.id)
   ??(w.region?.startsWith("拉丁美洲")?"拉美":w.region==="西班牙"?"西班牙":"地区待核")),
  originalLanguages:summary,
 };
}
const current=catalog(entities,relations);
let baseline,added;
if(process.argv[2]){
 const prev=await import(pathToFileURL(resolve(process.argv[2],"app/literature/atlas/network.ts")).href);
 baseline=catalog(prev.entities,prev.relations);
 const oldRelations=eligible(prev.relations),newRelations=eligible(relations);
 const oldNodes=new Set(prev.entities.map(n=>n.id)),nodes=new Map(entities.map(n=>[n.id,n]));
 const edges=[...newRelations].filter(([id])=>!oldRelations.has(id)).map(([,r])=>r);
 const addedNodes=entities.filter(n=>!oldNodes.has(n.id));
 const original=(r)=>[nodes.get(r.to),nodes.get(r.from)].find(n=>n?.kind==="作品")?.originalLanguage??"不直接连接原作";
 added={relations:edges.length,removedRelations:[...oldRelations.keys()].filter(id=>!newRelations.has(id)).length,
  kinds:by(addedNodes,n=>n.kind),worksByOriginalLanguage:by(addedNodes.filter(n=>n.kind==="作品"),language),
  relationTypes:by(edges,r=>r.type),relationCategories:by(edges,r=>categories.get(r.type)??"历史等其他事实"),
  relationsByWorkLanguage:by(edges,original)};
}
console.log(JSON.stringify({baseline,current,added},null,2));
