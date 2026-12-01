import {storage} from '../../../db/store';
import {principal,privateHeaders,fail} from '../../../lib/user-access';
export const dynamic='force-dynamic';
type Row={id:string;kind:'essay'|'oral-attempt';title:string;updatedAt:string;focus:unknown;language:unknown};
export async function GET(request:Request){
 try{
  const user=principal(request),db=storage();
  // Limit in SQL before returning text; ownership follows the archive's legacy-owner rule.
  const rows=await db.prepare(`SELECT id,kind,title,updated_at AS updatedAt,
    CASE WHEN kind='essay' THEN COALESCE(json_extract(payload,'$.latestReview.priorities[0]'),json_extract(payload,'$.firstReview.priorities[0]'))
         ELSE COALESCE(NULLIF(trim(json_extract(payload,'$.nextStep')),''),NULLIF(trim(json_extract(payload,'$.reflection')),'')) END AS focus,
    CASE WHEN kind='oral-attempt' THEN json_extract(payload,'$.item.language') ELSE 'English' END AS language
    FROM archive_records WHERE (owner_id=? OR (owner_id IS NULL AND ?=1)) AND kind IN ('essay','oral-attempt') AND json_valid(payload)
    ORDER BY updated_at DESC,id DESC LIMIT 101`).bind(user.id,user.legacyOwner?1:0).all<Row>();
  const items=rows.results.slice(0,100).filter(r=>typeof r.focus==='string'&&r.focus.trim()).map(r=>({id:r.id,kind:r.kind,title:r.title,updatedAt:r.updatedAt,focus:(r.focus as string).trim().slice(0,1000),language:typeof r.language==='string'?r.language.slice(0,40):''}));
  return Response.json({items,truncated:rows.results.length>100},{headers:privateHeaders});
 }catch(e){return fail(e,'主观题复习记录暂不可用，请稍后重试。');}
}
