// The immutable uploaded file is authoritative. OCR snapshots remain user-supplied, unverified evidence.
export function recognitionSnapshot(groups:unknown,previous:unknown,reset:boolean){
 if(!Array.isArray(groups))throw Error("题组无效。");
 const supplied=groups.filter((g:any)=>g&&Array.isArray(g.pdfPages));
 const old=Array.isArray(previous)?previous.find((g:any)=>g&&Array.isArray(g.pdfPages)):undefined;
 if(supplied.length>1)throw Error("每份原卷只能包含一套逐页识别记录。");
 const g=supplied[0]||old;if(!g)return null;
 const pages=g.pdfPages;
 if(!Array.isArray(pages)||!pages.length||pages.length>120||pages.some((p:unknown)=>typeof p!=="string")||pages.join("\n").length>60000)throw Error("逐页识别原文超限或格式无效。");
 const prior=old?.pdfPages;
 if(prior&&!reset&&JSON.stringify(prior)!==JSON.stringify(pages))throw Error("原始识别文字不可直接修改，请编辑修订栏或明确重新识别。");
 const revised=g.pdfRevised??old?.pdfRevised??{};
 if(!revised||typeof revised!=="object"||Array.isArray(revised)||Object.keys(revised).some(k=>!(/^[1-9]\d{0,2}$/.test(k))||Number(k)>pages.length||typeof revised[k]!=="string"||revised[k].length>60000)||Object.values(revised).join("\n").length>60000)throw Error("修订文字超限或页码无效。");
 const warnings=g.pdfWarnings??old?.pdfWarnings??[];
 if(!Array.isArray(warnings)||warnings.length>100||warnings.some((w:unknown)=>typeof w!=="string"||w.length>500))throw Error("识别警告格式无效。");
 return {pdfPages:pages,pdfRevised:revised,pdfWarnings:warnings};
}
