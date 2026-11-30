import {storage} from "../../../db/store";
import {AccessError, fail, principal, privateHeaders, readLimitedText, sameOrigin} from "../../../lib/user-access";

export const dynamic = "force-dynamic";
const reply = (data: unknown) => Response.json(data, {headers: privateHeaders});

function key(request: Request) {
  const owner = principal(request).id;
  const expected=request.headers.get("X-Exam-Draft-Owner");
  if(expected!==null&&expected!==encodeURIComponent(owner))throw new AccessError("登录账户已变化，未读取或同步草稿。",409);
  const packet = new URL(request.url).searchParams.get("packet");
  if (!packet || !/^[a-zA-Z0-9_-]{1,90}$/.test(packet)) throw new AccessError("无效的试卷编号。", 400);
  return [owner, packet] as const;
}

export async function GET(request: Request) {
  try {
    const [owner, packet] = key(request);
    const row = await storage().prepare("SELECT revision,payload FROM exam_drafts WHERE user_id=? AND packet_id=?")
      .bind(owner, packet).first<{revision: number; payload: string}>();
    const saved=row?JSON.parse(row.payload):null;
    return reply(row ? {revision: row.revision, draft: {answers:saved.answers,elapsedSeconds:saved.elapsedSeconds,index:saved.index}} : {revision: 0, draft: null});
  } catch (error) { return fail(error); }
}

export async function POST(request: Request) {
  try {
    sameOrigin(request);
    const [owner, packet] = key(request);
    const raw = await readLimitedText(request, 500000);
    let body;
    try { body = JSON.parse(raw); } catch { throw new AccessError("草稿不是有效的 JSON。", 400); }
    const {revision, draft, requestId, expectedOwner} = body || {};
    if(requestId!==undefined||expectedOwner!==undefined){
      if(expectedOwner!==owner)throw new AccessError('登录账户已变化，未同步草稿。',409);
      if(typeof requestId!=='string'||!/^[a-f0-9-]{36}$/i.test(requestId))throw new AccessError('无效的同步编号。',400);
    }
    if (!Number.isSafeInteger(revision) || revision < 0 || !draft ||
        !Number.isFinite(draft.elapsedSeconds) || draft.elapsedSeconds < 0 ||
        !Number.isSafeInteger(draft.index) || draft.index < 0 ||
        !draft.answers || typeof draft.answers !== "object" || Array.isArray(draft.answers) ||
        !Object.entries(draft.answers).every(([id, v]) => /^\d{1,6}$/.test(id) && typeof v === "string" && v.length <= 40000))
      throw new AccessError("草稿内容无效。", 400);
    const payload = JSON.stringify({answers: draft.answers, elapsedSeconds: draft.elapsedSeconds, index: draft.index,...(requestId?{requestId}:{})});
    const db = storage();
    const row = revision === 0
      ? await db.prepare("INSERT INTO exam_drafts(user_id,packet_id,revision,payload) VALUES(?,?,1,?) ON CONFLICT(user_id,packet_id) DO NOTHING RETURNING revision").bind(owner, packet, payload).first()
      : await db.prepare("UPDATE exam_drafts SET payload=?, revision=revision+1 WHERE user_id=? AND packet_id=? AND revision=? RETURNING revision").bind(payload, owner, packet, revision).first();
    if(!row&&requestId){const current=await db.prepare('SELECT revision,payload FROM exam_drafts WHERE user_id=? AND packet_id=?').bind(owner,packet).first<{revision:number;payload:string}>();if(current&&current.revision===revision+1&&current.payload===payload)return reply({revision:current.revision,replayed:true});}
    if (!row) throw new AccessError("另一台设备已更新草稿。请先读取云端草稿，或导出当前作答。", 409);
    return reply(row);
  } catch (error) { return fail(error); }
}
