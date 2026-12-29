import type {Entity,Relation} from "./network.ts";
import {connectedSeriesParts} from "./reading-connections.ts";
import {nonQuotaWorkIds} from "./reading-expansion.ts";

const creditTypes=new Set(["创作","传统署名"]);
const groupingOnly=new Set(["流派关联","同代并行","审美对照","文学史归类","举例","小说举例"]);
const unattributed=/^(?:佚名|无名氏|作者未详|不详|anonymous|unknown|anonymus)$/i;

export function measureSelectedWorks(nodes:Entity[],edges:Relation[]){
 const byId=new Map(nodes.map(n=>[n.id,n]));
 const selectedWorks=new Set(nodes.filter(n=>n.kind==="作品"&&!n.referenceOnly&&!nonQuotaWorkIds.has(n.id)&&!connectedSeriesParts.has(n.id)).map(n=>n.id));
 const creditedAuthors=new Set<string>();
 const owners=new Map<string,Set<string>>();
 const neighbors=new Map<string,Set<string>>();
 const literaryTypes=new Map<string,Set<string>>();
 const creditYears=new Map<string,number>();
 for(const edge of edges){
  if(creditTypes.has(edge.type)&&selectedWorks.has(edge.to)){
   const writer=byId.get(edge.from);
   if(writer?.kind==="作家"&&!unattributed.test(writer.name.trim())){
    creditedAuthors.add(writer.id);
    if(!owners.has(edge.to))owners.set(edge.to,new Set());
    owners.get(edge.to)!.add(writer.id);
    if(edge.year!==undefined&&edge.year<(creditYears.get(edge.to)??Infinity))creditYears.set(edge.to,edge.year);
   }
  }
  if(creditTypes.has(edge.type)||groupingOnly.has(edge.type))continue;
  for(const [id,other] of [[edge.from,edge.to],[edge.to,edge.from]]){
   if(!selectedWorks.has(id))continue;
   if(!neighbors.has(id))neighbors.set(id,new Set());
   if(!literaryTypes.has(id))literaryTypes.set(id,new Set());
   neighbors.get(id)!.add(other);
   literaryTypes.get(id)!.add(edge.type);
  }
 }
 const signedWorks=[...owners.keys()];
 const onlyCredit=signedWorks.filter(id=>!neighbors.has(id));
 return {selectedWorks,creditedAuthors,owners,neighbors,literaryTypes,creditYears,
  summary:{authors:creditedAuthors.size,creditedWorks:signedWorks.length,uncreditedWorks:selectedWorks.size-signedWorks.length,
   authorshipOnly:onlyCredit.length,withLiteraryConnection:signedWorks.length-onlyCredit.length,
   withBranches:signedWorks.filter(id=>(neighbors.get(id)?.size??0)>=2).length,
  },
 };
}
