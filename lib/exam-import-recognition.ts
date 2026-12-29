import {isList,isRecord} from "./value-guards.ts";

function hasPages(group:unknown):group is Record<string,unknown>&{pdfPages:unknown[]}{
 return isRecord(group)&&isList(group.pdfPages);
}

function revisions(value:unknown,pageCount:number):value is Record<string,string>{
 if(!isRecord(value))return false;
 for(const [key,text] of Object.entries(value)){
  if(!/^[1-9]\d{0,2}$/.test(key)||Number(key)>pageCount||typeof text!=="string"||text.length>60000)return false;
 }
 return Object.values(value).join("\n").length<=60000;
}

// The immutable uploaded file is authoritative. OCR snapshots remain user-supplied, unverified evidence.
export function recognitionSnapshot(groups:unknown,previous:unknown,reset:boolean){
 if(!isList(groups)||groups.some(group=>!isRecord(group)||("pdfPages" in group&&!isList(group.pdfPages))))throw Error("题组无效。");
 const supplied=groups.filter(hasPages);
 const old=isList(previous)?previous.find(hasPages):undefined;
 if(supplied.length>1)throw Error("每份原卷只能包含一套逐页识别记录。");
 const g=supplied[0]||old;
 if(!g)return null;
 const pages=g.pdfPages;
 if(!pages.length||pages.length>120||!pages.every(p=>typeof p==="string")||pages.join("\n").length>60000)throw Error("逐页识别原文超限或格式无效。");
 const prior=old?.pdfPages;
 if(prior&&!reset&&JSON.stringify(prior)!==JSON.stringify(pages))throw Error("原始识别文字不可直接修改，请编辑修订栏或明确重新识别。");
 const revised=g.pdfRevised??old?.pdfRevised??{};
 if(!revisions(revised,pages.length))throw Error("修订文字超限或页码无效。");
 const warnings=g.pdfWarnings??old?.pdfWarnings??[];
 if(!isList(warnings)||warnings.length>100||!warnings.every(w=>typeof w==="string"&&w.length<=500))throw Error("识别警告格式无效。");
 return {pdfPages:pages,pdfRevised:revised,pdfWarnings:warnings};
}
