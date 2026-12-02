import {queryNetwork} from "../../../literature/atlas/network";
export async function GET(request:Request){
 try{return Response.json(queryNetwork(new URL(request.url).searchParams));}
 catch{return Response.json({error:"实体或查询无效"},{status:400});}
}
