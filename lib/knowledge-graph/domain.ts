import {entities,relations,withEvidence} from "../../app/literature/atlas/network";
import {entityHref} from "../../app/literature/atlas/identity";
import {digest} from "../research-assistant-contract";

export type DomainGraph={
 entities:{id:string;title:string;kind:string;alias:string;workId?:string;href:string;version:string}[];
 relations:{from:string;to:string;type:string;evidence:string;status:string;citation:{id:string;title:string;url:string;locator:string;publisher:string;year:string;language:string;version:string|null;accessedAt:string|null};year?:number}[];
};
let cached:Promise<DomainGraph>|undefined;
export function publicDomainGraph(){
 return cached??=(async()=>{
   const rows=await Promise.all(entities.map(async e=>({id:e.id,title:e.name,kind:e.kind,alias:e.alias,workId:e.workId,href:entityHref(e.id),version:await digest(e)})));
   return {entities:rows,relations:relations.map(({source, ...relation})=>{
     const {citation}=withEvidence({...relation,source});
     return {...relation,citation};
   })};
 })();
}
