import {storage} from "../../db/store";

type DB=ReturnType<typeof storage>;
type Archive={id:string;kind:string;createdAt:string;updatedAt:string;payload:string};

export async function loadTraining(db:DB,owner:string){
  const sizes=await db.prepare(`SELECT id,length(cast(payload AS blob)) AS size FROM archive_records
      WHERE owner_id=? AND kind IN ('written-attempt','oral-attempt','essay','error-set','review-attempt')
      ORDER BY updated_at DESC,id DESC LIMIT 251`).bind(owner).all<{id:string;size:number}>();
  let size=0;
  const ids:string[]=[];
  for(const row of sizes.results.slice(0,250)){
    size+=row.size;
    if(size>3_000_000)break;
    ids.push(row.id);
  }
  const records=ids.length?await db.prepare(`SELECT id,kind,created_at AS createdAt,updated_at AS updatedAt,payload FROM archive_records
    WHERE owner_id=? AND id IN (SELECT value FROM json_each(?))`).bind(owner,JSON.stringify(ids)).all<Archive>():{results:[] as Archive[]};
  return {
    records:records.results.map(row=>({...row,payload:JSON.parse(row.payload)})),
    truncated:sizes.results.length>ids.length,
  };
}
