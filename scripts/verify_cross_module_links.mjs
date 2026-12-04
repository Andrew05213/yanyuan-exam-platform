import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import vm from "node:vm";
const source=readFileSync(new URL("../public/mistakes.js",import.meta.url),"utf8");
const context={
 StudyFlow:{e:value=>String(value??"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]))},
 WorkflowEngine:{feedback:()=>({optionAnalysis:"fixture",method:["method"],learningPoints:["point"]})},
 Hub:{safeRich:value=>String(value??""),paragraphs:value=>String(value??"")},
};
vm.runInNewContext(source+"\nglobalThis.__MistakeUI=MistakeUI;",context);
const ui=context.__MistakeUI;
const entry={qid:7,selected:"B",correct:"A",question:{kind:"mc",stem:"Which answer is supported?",tag:"Reading inference",options:["one","two","three","four"],analysis:"The passage supports A."}};
const html=ui.analysisHTML({sourceAttemptId:"attempt_123",entries:[entry]},true);
assert.ok(html.includes('href="#attempt/attempt_123/q/7"'));
assert.ok(html.includes("返回原始作答中的这道题"));
assert.ok(!ui.analysisHTML({entries:[entry]},true).includes("返回原始作答中的这道题"));
assert.ok(!ui.analysisHTML({sourceAttemptId:"unsafe/route",entries:[entry]},true).includes('href="#attempt/'));
console.log("PASS: archived wrong answers link to the exact original attempt question only when the source anchor is valid.");
