import {archivedReport} from '../../../lib/research-projects/report-store';
import {quoteChoices} from '../../../lib/research-projects/proof';
import {creationId,projectReceipt,sameReceipt,type ProjectReceipt} from '../../../lib/research-projects/receipt';
import {checkArchive,benchChange,benchView,options,sourceResolver,ref,kinds,projectGraph,type Kind} from '../../../lib/research-projects/workbench';
import {docx,markdown,printHtml} from '../../../lib/research-results/core.mjs';
import {storage} from '../../../db/store';
import {AccessError,fail,principal,privateHeaders,readLimitedText,sameOrigin} from '../../../lib/user-access';
import {noteId} from '../../literature/notes';
import {membershipScope,scopeArgs} from '../../../lib/research-projects/visibility';
import {
  addMilestone,createProject,invite,linkPrivateNote,respond,revoke,role,setMilestone,
  transition,unlinkPrivateNote,updateProject,viewProject,
} from '../../../lib/research-projects/core.mjs';

export const dynamic='force-dynamic';
const json=(data:unknown,status=200)=>Response.json(data,{status,headers:privateHeaders});
const missing=()=>new AccessError('研究项目不存在或无法访问。',404);
const stale=()=>new AccessError('项目已更新，请重新读取后重试。',409);
const bad=()=>new AccessError('请检查项目字段。',400);
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
type Member={userId:string;state:string;key:string};
type Project={id:string;ownerId:string;title:string;question:string;description:string;status:string;revision:number;
  createdWith?:ProjectReceipt;lastWrite?:ProjectReceipt;workbench?:Awaited<ReturnType<typeof benchChange>>;members:Member[];milestones:{id:string;title:string;done:boolean}[];links:{ownerId:string;noteId:string}[]};
type Row={payload:string;updatedAt:string};
type Note={id:string;title:string};
type LinkedNote=Note&{folder:string};
type Store=ReturnType<typeof storage>;

// Visibility is scoped in the database, including invitations and current membership.
const safeId=(value:unknown)=>{if(typeof value!=='string'||!uuid.test(value))throw missing();return value;};
const readProject=(row:Row)=>JSON.parse(row.payload) as Project;

async function notes(db:Store,actor:string,offset:number,search:string){
  const rows=(await db.prepare("SELECT id,title FROM entries WHERE user_id=? AND folder='active'"+
    " AND (?='' OR instr(lower(title),lower(?))>0) ORDER BY updated_at DESC,id LIMIT 51 OFFSET ?")
    .bind(actor,search,search,offset).all<Note>()).results;
  return {notes:rows.slice(0,50),nextNoteOffset:rows.length>50?offset+50:null};
}

function summary(project:Project,actor:string,updatedAt:string){
  return {id:project.id,title:project.title,status:project.status,revision:project.revision,...(actor===project.ownerId?{question:project.question}:{}),
    role:role(project,actor)??'invited',updatedAt};
}

async function detail(project:Project,actor:string,db:Store){
  const view=viewProject(project,actor);
  const ownedIds=project.links.filter(l=>l.ownerId===actor).map(l=>l.noteId);
  const links=ownedIds.length?(await db.prepare("SELECT l.value AS id,COALESCE(e.title,'笔记已不可用') AS title,COALESCE(e.folder,'missing') AS folder"+
    " FROM json_each(?) l LEFT JOIN entries e ON e.user_id=? AND e.id=l.value ORDER BY e.updated_at DESC,l.value")
    .bind(JSON.stringify(ownedIds),actor).all<LinkedNote>()).results:[];
  return {id:view.id,title:view.title,question:view.question,description:view.description,status:view.status,
    revision:view.revision,role:view.role,milestones:view.milestones,
    links,
    ...(view.role==='owner'?{members:project.members.map(m=>({id:m.key,state:m.state}))}:{})};
}

async function loadProject(db:Store,actor:string,id:string){
  const row=await db.prepare("SELECT p.payload,p.updated_at AS updatedAt FROM research_projects p WHERE p.id=? AND ("+membershipScope+")")
    .bind(id,...scopeArgs(actor)).first<Row>();
  if(!row)throw missing();
  return {project:readProject(row),updatedAt:row.updatedAt};
}

async function allowedPair(db:Store,a:string,b:string,write=false){
  return !!await db.prepare("SELECT 1 FROM research_memberships a JOIN research_memberships b"+
    " ON b.user_id=? AND b.state='active' AND b.role IN ('member','moderator')"+
    " WHERE a.user_id=? AND a.state='active' AND a.role IN ('member','moderator')"+
    " AND (?=0 OR a.mute_until IS NULL OR a.mute_until<=?)"+
    " AND NOT EXISTS(SELECT 1 FROM research_blocks WHERE (blocker_id=a.user_id AND blocked_id=b.user_id) OR (blocker_id=b.user_id AND blocked_id=a.user_id))")
    .bind(b,a,write?1:0,new Date().toISOString()).first();
}

function failure(error:unknown){
  const message=error instanceof Error?error.message:'';
  if(message==='revision_conflict')return fail(stale());
  if(message==='not_found')return fail(missing());
  if(message==='invitation_denied')return fail(new AccessError('双方须有有效的研究社区资格，才能邀请或接受。',403));
  if(message==='already_invited'||message==='duplicate_link')return fail(new AccessError('这项记录已存在，请刷新。',409));
  if(/^(invalid_|project_inactive|member_limit|milestone_limit|link_limit)/.test(message))return fail(bad());
  return fail(error,'研究项目暂不可用，请稍后重试。');
}

export async function GET(request:Request){
  try{
    const {id:actor}=principal(request),db=storage(),params=new URL(request.url).searchParams;
    const requested=params.get('id');
    if(requested){
      const id=safeId(requested),mode=params.get('mode');
      if(mode){
        if(mode!=='bench-report'){
          const owned=await db.prepare("SELECT 1 FROM research_projects WHERE id=? AND owner_id=? AND status IN ('active','archived')").bind(id,actor).first();
          if(!owned)throw missing();
        }
        if(mode==='bench-search'){
          const kind=params.get('kind') as Kind;
          if(!kinds.includes(kind))throw bad();
          return json({items:await options(db,actor,kind,params.get('q')??'',id)});
        }
        if(mode==='bench-source'){
          let pointer;try{pointer=ref(JSON.parse(params.get('source')??''));}catch{throw bad();}
          const found=await sourceResolver(db,actor)(pointer);
          return json({...found,text:found.text.slice(0,2400)});
        }
        if(mode==='bench-report'){
          const archived=(await archivedReport(db,actor,params.get('report')??'',id))?.archive;
          if(!archived)throw missing();
          const format=params.get('format')
          if(!format)return json(archived)
          const current=await checkArchive(db,actor,archived)
          if(format==='check')return json({available:true,legacy:current!==archived.report,sources:archived.manifest?.sources.length??null})
          if(format==='docx')return new Response(docx(current).buffer as ArrayBuffer,{headers:{...privateHeaders,'Content-Type':'application/vnd.openxmlformats-officedocument.wordprocessingml.document','Content-Disposition':'attachment; filename="wachi-research.docx"'}});
          if(format==='markdown')return new Response(markdown(current),{headers:{...privateHeaders,'Content-Type':'text/markdown; charset=utf-8','Content-Disposition':'attachment; filename="wachi-research.md"'}});
          if(format==='print')return new Response(printHtml(current),{headers:{...privateHeaders,'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'"}});
          throw bad();
        }
        throw bad();
      }
      const {project,updatedAt}=await loadProject(db,actor,id);
      if(!role(project,actor))return json({project:summary(project,actor,updatedAt),notes:[]});
      const offset=Number(params.get('noteOffset')??0),search=params.get('noteQuery')?.trim()??'';
      if(!Number.isSafeInteger(offset)||offset<0||offset>100000||search.length>120)throw bad();
      const [projectDetail,picker]=await Promise.all([detail(project,actor,db),notes(db,actor,offset,search)]);
      return json({project:projectDetail,...picker,...(project.ownerId===actor?{workbench:await benchView(db,project,actor),projectGraph:projectGraph(project.id)}:{})});
    }
    const offset=Number(params.get('offset')??0);
    const search=params.get('q')?.trim()??'';
    if(!Number.isSafeInteger(offset)||offset<0||offset>10000||search.length>120)throw bad();
    const rows=(await db.prepare("SELECT json_remove(p.payload,'$.workbench') AS payload,p.updated_at AS updatedAt FROM research_projects p WHERE ("+membershipScope+
      ") AND (?='' OR instr(lower(json_extract(p.payload,'$.title')),lower(?))>0)"+
      " ORDER BY p.updated_at DESC,p.id LIMIT 51 OFFSET ?").bind(...scopeArgs(actor),search,search,offset).all<Row>()).results;
    const member=await db.prepare("SELECT id FROM research_memberships WHERE user_id=? AND state='active' AND role IN ('member','moderator')").bind(actor).first<{id:string}>();
    return json({projects:rows.slice(0,50).map(r=>summary(readProject(r),actor,r.updatedAt)),
      next:rows.length>50?offset+50:null,collaborationCode:member?.id??null});
  }catch(error){return failure(error);}
}

export async function POST(request:Request){
  try{
    const {id:actor}=principal(request);sameOrigin(request);
    const db=storage(),body=JSON.parse(await readLimitedText(request,16000)),now=new Date().toISOString();
    if(!body||typeof body!=='object'||Array.isArray(body))throw bad();
    const stamp=await projectReceipt(actor,body)
    if(body.action==='create'){
      const p:Project=createProject({projectId:stamp?creationId(stamp):crypto.randomUUID(),actor,title:body.title,question:body.question??'',description:body.description??''});
      if(body.source!==undefined){
        if(!p.question.trim())throw new AccessError('请填写研究问题。',400);
        p.workbench=await benchChange(db,p,{action:'bench-attach-source',source:body.source},new URL(request.url).origin);
      }
      if(stamp)p.createdWith=stamp
      const created=await db.prepare('INSERT INTO research_projects(id,owner_id,payload,status,revision,updated_at) SELECT ?,?,?,?,?,?'+
        ' WHERE (SELECT count(*) FROM research_projects WHERE owner_id=?)<50 ON CONFLICT(id) DO NOTHING')
        .bind(p.id,actor,JSON.stringify(p),p.status,p.revision,now,actor).run();
      if(!created.meta.changes){
        if(stamp){
          const row=await db.prepare('SELECT payload,updated_at AS updatedAt FROM research_projects WHERE id=? AND owner_id=?').bind(p.id,actor).first<Row>()
          if(row){
            const initial=readProject(row)
            if(sameReceipt(initial.createdWith,stamp))return json({id:initial.id,revision:initial.revision,replayed:true})
            throw stale()
          }
        }
        throw new AccessError('每位用户最多保存 50 个研究项目。',409)
      }
      return json({id:p.id,...(stamp?{revision:1,replayed:false}:{})},201);
    }
    const id=safeId(body.id),{project:p}=await loadProject(db,actor,id);
    const expected=body.revision;
    if(!Number.isSafeInteger(expected))throw stale()
    const replay=(current:Project)=>current.revision===expected+1&&sameReceipt(current.lastWrite,stamp)
    if(p.revision!==expected){
      if(replay(p))return json({ok:true,id,revision:p.revision,replayed:true})
      throw stale()
    }
    if(stamp&&p.lastWrite?.key===stamp.key)throw stale()
    const isOwner=p.ownerId===actor;
    if(!isOwner&&!role(p,actor)&&!['respond','leave'].includes(body.action))throw missing();
    if(body.action==='inspect-evidence'){
      if(!isOwner)throw missing()
      const source=await sourceResolver(db,actor)(ref(body.source))
      return json(quoteChoices(source,body.quote,body.page))
    }
    let next:Project;
    switch(body.action){
      case 'update':
        next=updateProject(p,actor,expected,{title:body.title,question:body.question,description:body.description});break;
      case 'archive':
      case 'restore':
        next=transition(p,actor,expected,body.action==='archive'?'archived':'active');break;
      case 'delete': {
        if(body.confirm!==true)throw bad();
        transition(p,actor,expected,'deleted');
        const result=await db.prepare('DELETE FROM research_projects WHERE id=? AND owner_id=? AND revision=?').bind(id,actor,expected).run();
        if(!result.meta.changes)throw stale();
        return json({ok:true});
      }
      case 'invite': {
        if(!isOwner)throw missing();
        const code=safeId(body.code);
        const target=await db.prepare("SELECT user_id AS uid FROM research_memberships WHERE id=? AND state='active'").bind(code).first<{uid:string}>();
        if(!target||!await allowedPair(db,actor,target.uid,true))throw new Error('invitation_denied');
        next=invite(p,actor,expected,target.uid,true);
        next.members=next.members.filter(m=>['pending','active'].includes(m.state));
        next.members=next.members.map(m=>m.userId===target.uid?{...m,key:crypto.randomUUID()}:m);
        break;
      }
      case 'respond':
        next=respond(p,actor,expected,body.accept,body.accept!==true||await allowedPair(db,actor,p.ownerId));break;
      case 'leave':
        next=revoke(p,actor,expected,actor);break;
      case 'revoke':{
        if(!isOwner)throw missing();
        const member=p.members.find(m=>m.key===body.memberId);
        if(!member)throw missing();
        next=revoke(p,actor,expected,member.userId);break;
      }
      case 'milestone-add':
        next=addMilestone(p,actor,expected,{id:crypto.randomUUID(),title:body.title});break;
      case 'milestone-toggle':
        next=setMilestone(p,actor,expected,body.milestoneId,body.done);break;
      case 'link':{
        if(!noteId(body.noteId))throw bad();
        const note=await db.prepare('SELECT id,user_id AS ownerId,folder FROM entries WHERE user_id=? AND id=?').bind(actor,body.noteId).first();
        next=linkPrivateNote(p,actor,expected,note);break;
      }
      case 'unlink':
        next=unlinkPrivateNote(p,actor,expected,body.noteId);break;
      default:
        if(typeof body.action!=='string'||!body.action.startsWith('bench-'))throw bad();
        if(!isOwner)throw missing();
        const workbench=await benchChange(db,p,body,new URL(request.url).origin);
        next={...p,workbench,revision:p.revision+1};
        const sourceCount=new Set([...(workbench.materials??[]),...workbench.review.map(r=>r.source),...workbench.hypotheses.flatMap(h=>h.evidence.flatMap(e=>e.reading?[e.source,e.reading.source]:[e.source]))].map(r=>JSON.stringify(r))).size;
        if(sourceCount>30)throw new AccessError('每个项目最多可核对 30 份不同来源。',409);
        if(new TextEncoder().encode(JSON.stringify(next)).length>850000)throw new AccessError('项目容量已满。',409);
        break;
    }
    if(stamp)next.lastWrite=stamp
    else delete next.lastWrite
    const result=await db.prepare('UPDATE research_projects AS p SET payload=?,status=?,revision=?,updated_at=? WHERE p.id=? AND p.revision=? AND ('+membershipScope+')')
      .bind(JSON.stringify(next),next.status,next.revision,now,id,expected,...scopeArgs(actor)).run();
    if(!result.meta.changes){
      if(stamp){
        const {project:current}=await loadProject(db,actor,id)
        if(replay(current))return json({ok:true,id,revision:current.revision,replayed:true})
      }
      throw stale()
    }
    return json({ok:true,id,...(stamp?{revision:next.revision,replayed:false}:{})});
  }catch(error){return failure(error instanceof SyntaxError?bad():error);}
}
