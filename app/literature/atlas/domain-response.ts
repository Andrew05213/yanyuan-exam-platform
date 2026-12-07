import {queryAtlasReadings} from "./atlas-reading-domain.ts";
import {queryNetwork} from "./network.ts";
import {queryStars} from "./star-domain.ts";
export function domainResponse(request:Request,stars=queryStars){
 try{
  const query=new URL(request.url).searchParams;
  if(query.size>12||Array.from(query.values()).some(value=>value.length>200))throw Error("查询超过长度限制");
  if(query.has("stars"))return Response.json(stars(query));
  const atlasAuthor=query.get("atlasAuthor");
  return Response.json(atlasAuthor===null?queryNetwork(query):queryAtlasReadings(atlasAuthor));
 }catch{return Response.json({error:"实体或查询无效"},{status:400});}
}
