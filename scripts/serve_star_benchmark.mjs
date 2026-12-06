// Loopback-only fixture adapter for the built literature client and domain handler.
import http from "node:http";
import {readFile} from "node:fs/promises";
import {domainResponse} from "../app/literature/atlas/domain-response.ts";
import {syntheticCatalog} from "./benchmark_literature_stars.mjs";
const {query}=syntheticCatalog();
const base=new URL("../public/",import.meta.url);
const server=http.createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,"http://127.0.0.1");
  if(url.pathname==="/api/literature/domain"&&url.searchParams.has("stars")){
   const result=domainResponse(new Request(url),query);
   res.writeHead(result.status,{"content-type":"application/json"});return res.end(await result.text());
  }
  if(url.pathname.startsWith("/api/")){res.writeHead(401,{"content-type":"application/json"});return res.end("{}");}
  let file=url.pathname.slice(1);
  if(file==="literature")file="literature-app/index.html";
  if(!/^literature-app\/(?:index\.html|assets\/[\w.-]+\.(?:js|css))$/.test(file)&&file!=="workspace-design.css"){res.writeHead(404);return res.end();}
  const bytes=await readFile(new URL(file,base));
  const mime=file.endsWith(".js")?"text/javascript":file.endsWith(".css")?"text/css":"text/html";
  res.writeHead(200,{"content-type":mime+"; charset=utf-8"});res.end(bytes);
 }catch{res.writeHead(500);res.end();}
});
server.listen(0,"127.0.0.1",()=>console.log("http://127.0.0.1:"+server.address().port));
