import {AccessError} from "../user-access";
import {diagnosticOptions} from "./diagnostics";
import {planningOptions} from "./planning";

const defaultSettings=()=>({weights:diagnosticOptions(new URLSearchParams()).weights,target:null as number|null,
 lock:[] as string[],reject:[] as string[],watch:false,morning:"",evening:"",weekly:"",
 dailyMicros:0,requestMicros:0,statement:""});
type Settings=ReturnType<typeof defaultSettings>;
const bad=()=>new AccessError("请检查学习统筹设置。",400);
export async function chiefSettings(db:D1Database,user:string){
 const row=await db.prepare("SELECT revision,payload FROM study_chief_settings WHERE user_id=?").bind(user).first<{revision:number;payload:string}>();
 return {revision:row?.revision??0,value:row?{...defaultSettings(),...JSON.parse(row.payload)} as Settings:defaultSettings()};
}
export function settingsQuery(settings:Settings){
 const params=new URLSearchParams();
 for(const [key,value] of Object.entries(settings.weights))params.set(key,String(value));
 if(settings.target!==null)params.set("target",String(settings.target));
 settings.lock.forEach(id=>params.append("lock",id));settings.reject.forEach(id=>params.append("reject",id));
 return params;
}
export async function saveChiefSettings(db:D1Database,user:string,expected:unknown,input:unknown){
 if(!Number.isSafeInteger(expected)||Number(expected)<0||!input||typeof input!=="object")throw bad();
 const v=input as Settings,defaults=defaultSettings();
 if(Object.keys(v).some(k=>!Object.hasOwn(defaults,k))||!v.weights||Object.keys(v.weights).some(k=>!Object.hasOwn(defaults.weights,k))||
  !Object.values(v.weights).every(n=>Number.isInteger(n)&&n>=0&&n<=10)||
  !(v.target===null||Number.isInteger(v.target)&&v.target!>=1&&v.target!<=100)||
  !Array.isArray(v.lock)||!Array.isArray(v.reject)||[...v.lock,...v.reject].some(id=>typeof id!=="string")||
  typeof v.watch!=="boolean"||[v.morning,v.evening,v.weekly].some(t=>typeof t!=="string"||!/^$|^(?:[01]\d|2[0-3]):[0-5]\d$/.test(t))||
  ![v.dailyMicros,v.requestMicros].every(n=>Number.isSafeInteger(n)&&n>=0&&n<=100_000_000)||v.requestMicros>v.dailyMicros||
  typeof v.statement!=="string"||v.statement.length>8000)throw bad();
 const normalized={...v,weights:{...defaults.weights,...v.weights},statement:v.statement.trim()};
 planningOptions(settingsQuery(normalized));
 const result=await db.prepare(`INSERT INTO study_chief_settings(user_id,revision,payload,updated_at)
  SELECT ?,1,?,? WHERE ?=0 OR EXISTS(SELECT 1 FROM study_chief_settings WHERE user_id=? AND revision=?)
  ON CONFLICT(user_id) DO UPDATE SET revision=study_chief_settings.revision+1,payload=excluded.payload,updated_at=excluded.updated_at
  WHERE study_chief_settings.revision=?`).bind(user,JSON.stringify(normalized),new Date().toISOString(),expected,user,expected,expected).run();
 if(!result.meta.changes)throw new AccessError("设置已更新，请刷新后重试。",409);
 return chiefSettings(db,user);
}
