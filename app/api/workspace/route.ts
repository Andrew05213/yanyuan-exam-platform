import {storage} from "../../../db/store";
import {AccessError,fail,principal,privateHeaders,readLimitedText,sameOrigin} from "../../../lib/user-access";
import {parseTarget,recentEdits,related,resolver,type Target} from "../../../lib/workspace/targets";

export const dynamic="force-dynamic";
const json=(data:unknown)=>Response.json(data,{headers:privateHeaders});
const missing=()=>new AccessError("此资料已移除或无法访问。",404);
const key=(t:Target)=>JSON.stringify([t.kind,t.id,t.revision]);
type Activity=Target&{seenAt:string;favorite?:number};
export async function GET(request:Request){
 try{
  const user=principal(request),db=storage(),p=new URL(request.url).searchParams,resolve=resolver(db,user);
  if(p.has("kind")){
   const target=parseTarget(Object.fromEntries(p)),base=await resolve(target);
   if(!base)throw missing();
   const [row,groups]=await Promise.all([
    db.prepare("SELECT favorite FROM workspace_activity WHERE owner_id=? AND kind=? AND target_id=? AND revision=?").bind(user.id,target.kind,target.id,target.revision).first<{favorite:number}>(),
    related(db,user,target,base,resolve)
   ]);
   return json({title:base.title,href:base.href,favorite:row?.favorite===1,groups});
  }
  const favorites=p.get("view")==="favorites",offset=Number(p.get("offset")??0);
  if(!Number.isSafeInteger(offset)||offset<0||offset>80)throw new AccessError("页码无效。",400);
  const activity=await db.prepare("SELECT kind,target_id AS id,revision,seen_at AS seenAt,favorite FROM workspace_activity WHERE owner_id=? AND (?=0 OR favorite=1) ORDER BY seen_at DESC,kind,target_id,revision LIMIT ? OFFSET ?").bind(user.id,favorites?1:0,favorites?17:20,favorites?offset:0).all<Activity>();
  const combined=new Map(activity.results.slice(0,favorites?16:20).map(item=>[key(item),item]));
  if(!favorites){
   for(const item of await recentEdits(db,user)){
    const previous=combined.get(key(item));
    if(!previous||previous.seenAt<item.seenAt)combined.set(key(item),{...item,favorite:previous?.favorite});
   }
  }
  const items=(await Promise.all([...combined.values()].sort((a,b)=>b.seenAt.localeCompare(a.seenAt)).map(async item=>{
   const base=await resolve(item);
   if(!base)return favorites?{...item,title:"资料已不可用",href:"",favorite:true}:null;
   return {...item,title:base.title,href:base.href,favorite:item.favorite===1};
  }))).filter(item=>item!==null);
  return json({items:items.slice(0,favorites?16:20),next:favorites&&activity.results.length>16?offset+16:null});
 }catch(e){return fail(e,"工作记录暂不可用，请稍后重试。");}
}
export async function POST(request:Request){
 try{
  sameOrigin(request);
  const user=principal(request),db=storage();
  let body;try{body=JSON.parse(await readLimitedText(request,2000));}catch(e){if(e instanceof AccessError)throw e;throw new AccessError("工作记录格式无效。",400);}
  const action=body?.action,target=parseTarget(body??{}),args=[user.id,target.kind,target.id,target.revision];
  if(action==="unfavorite"){
   await db.prepare("UPDATE workspace_activity SET favorite=0 WHERE owner_id=? AND kind=? AND target_id=? AND revision=?").bind(...args).run();
   return json({favorite:false});
  }
  if(action!=="open"&&action!=="favorite")throw new AccessError("操作无效。",400);
  const base=await resolver(db,user)(target);
  if(!base)throw missing();
  const stamp=new Date().toISOString(),favorite=action==="favorite";
  const save=db.prepare(`INSERT INTO workspace_activity(owner_id,kind,target_id,revision,seen_at,favorite)
   SELECT ?,?,?,?,?,? WHERE (?=0 OR (SELECT count(*) FROM workspace_activity WHERE owner_id=? AND favorite=1)<80
      OR EXISTS(SELECT 1 FROM workspace_activity WHERE owner_id=? AND kind=? AND target_id=? AND revision=? AND favorite=1))
   ON CONFLICT(owner_id,kind,target_id,revision) DO UPDATE SET seen_at=MAX(excluded.seen_at,workspace_activity.seen_at),favorite=MAX(excluded.favorite,workspace_activity.favorite)`)
   .bind(...args,stamp,favorite?1:0,favorite?1:0,user.id,...args);
  const [saved]=await db.batch([save,db.prepare("DELETE FROM workspace_activity WHERE owner_id=? AND favorite=0 AND rowid IN (SELECT rowid FROM workspace_activity WHERE owner_id=? AND favorite=0 ORDER BY seen_at DESC,rowid DESC LIMIT -1 OFFSET 80)").bind(user.id,user.id)]);
  if(!saved.meta.changes&&favorite)throw new AccessError("最多收藏 80 项，请先取消一项收藏。",409);
  return json({ok:true,favorite});
 }catch(e){return fail(e,"保存工作记录失败。");}
}
