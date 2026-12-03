export function trainingHref(kind:"private"|"text"|"report",id:string,version:string){
 return "/literature?"+new URLSearchParams({trainKind:kind,trainId:id,trainVersion:version})+"#training-source";
}
