// The current document is shared by independent text and parallel desks.
// A comparison changes the entry component, so it must reload on this origin.
export function enterParallelDesk(run?: string) {
  const destination = new URL('/humanities', location.origin)
  if (run) destination.searchParams.set('run', run)
  else destination.searchParams.set('parallel', '1')
  location.assign(destination.href)
}

export const graphLink=(kind:string,...parts:string[])=>"/?kgFocus="+encodeURIComponent(kind+":"+JSON.stringify(parts))+"#knowledge-graph";
export const sourceLink=(id:string,revision:number,passage?:string)=>"/humanities?"+new URLSearchParams({id,revision:String(revision),...(passage?{passage}:{})}).toString();
