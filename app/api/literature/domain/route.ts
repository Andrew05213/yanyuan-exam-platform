import {queryNetwork} from "../../../literature/atlas/network";
import {queryStars} from "../../../literature/atlas/star-domain.ts";
export async function GET(request:Request){
 try{
   const query=new URL(request.url).searchParams;
   if(query.size>12||Array.from(query.values()).some(value=>value.length>200))throw Error("查询超过长度限制");
   return Response.json(query.has("stars")?queryStars(query):queryNetwork(query));
 }
 catch{return Response.json({error:"实体或查询无效"},{status:400});}
}
