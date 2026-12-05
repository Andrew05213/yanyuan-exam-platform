import {storage} from "../../../db/store";
import {fail,principal,privateHeaders} from "../../../lib/user-access";
import {evidenceInput,studyEvidence} from "../../../lib/study-chief/evidence";

import {studyOverview} from "../../../lib/study-chief/overview";

import {diagnosticOptions,studyDiagnostics} from "../../../lib/study-chief/diagnostics";

export const dynamic="force-dynamic";
export async function GET(request:Request){
  try{
    const {id}=principal(request);
    const params=new URL(request.url).searchParams,db=storage();
    const data=params.has("source")?await studyEvidence(db,id,evidenceInput(params)):
      params.get("view")==="diagnostics"?await studyDiagnostics(db,id,diagnosticOptions(params)):
      await studyOverview(db,id);
    return Response.json(data,{headers:privateHeaders});
  }catch(error){
    return fail(error,"学习证据暂时无法读取。");
  }
}
