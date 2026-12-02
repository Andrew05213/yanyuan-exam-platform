export const graphLink=(kind:string,...parts:string[])=>"/?kgFocus="+encodeURIComponent(kind+":"+JSON.stringify(parts))+"#knowledge-graph";
export const sourceLink=(id:string,revision:number,passage?:string)=>"/humanities?"+new URLSearchParams({id,revision:String(revision),...(passage?{passage}:{})}).toString();
