export type Node={id:string;kind:string;title:string;version:string;source:string;detail:string;href:string};
export type State={concepts:{id:string;title:string;description:string;revision:number;createdAt:string;updatedAt:string}[];links:{id:string;from:string;to:string;relation:string;note:string;fromVersion:string;toVersion:string;createdAt:string;updatedAt:string;suggestion:boolean;suggestionId:string|null}[];dismissed:string[]};
export type Input={domain?:import('./domain').DomainGraph;resources:{id:string;domainId?:string;title:string;author:string;era:string;theme:string;version:string}[];notes:{id:string;title:string;workId:string|null;tags:string|null;discipline:string|null;revision:number}[];projects:{id:string;title:string;revision:number;noteIds:string[];domainIds?:string[]}[];projectReports?:{projectId:string;id:string;title:string;at:string}[];weaknesses:{subject:string;tag:string;uniqueWrong:number;lastSeen:string}[];studyReferences?:{tag:string;subject:string;uniqueWrong:number;materials:{id:string;title:string;href:string}[]}[];references?:{id:string;title:string;revision:number;authors:string[];year:string;tags:string[];noteIds:string[];projectIds:string[]}[];records?:{id:string;kindLabel:string;title:string;revision:number;updatedAt:string;schoolId:string;href:string;literatureWorkId?:string|null;packetId?:string|null;nestedPacketId?:string|null;parentId?:string|null}[];studyTasks?:{id:string;day:string;title:string;kind:string;kindLabel:string;status:string;statusLabel:string;sourceId:string;minutes:number|null;evidenceId?:string|null}[];examSources?:{id:string;filename:string;revision:number;updatedAt:string;approved:boolean;questionCount:number;source:string}[];questionSets?:{id:string;title:string;revision:number;updatedAt:string;subject:string;section:string;difficulty:string;reviewStatus:string;questionCount:number}[];researchRuns?:{id:string;title:string;version:string;updatedAt:string;projectId:string;analysis:boolean;selection:{kind:string;id:string}[]}[];importLinks?:{recordId:string;examId:string}[];humanities?:import('../humanities/graph-source').HumanitiesInput};
export const types:string[],relations:string[],derivedRelations:string[];
export function blank():State;
export function key(kind:string,...parts:string[]):string;
type GraphLink = State['links'][number]
export type Edge = {
  id: string
  from: string
  to: string
  relation: string
  source: string
  note: string
} & (
  | (GraphLink & { manual: true; stale: boolean; provenance: 'user' })
  | {
      manual: false
      stale: false
      provenance?: string
      kind?: string
      citation?: import('./domain').DomainGraph['relations'][number]['citation']
      year?: number
    }
)
export type Suggestion = { id: string; from: string; to: string; topicId: string; reason: string }
export type Graph = {
  nodes: Node[]
  edges: Edge[]
  suggestions: Suggestion[]
  dismissed: Suggestion[]
  inactive: Pick<GraphLink, 'id' | 'relation'>[]
  limitedSuggestions: boolean
}
type NamedSuggestion = Suggestion & { fromTitle?: string; toTitle?: string }
export type GraphPage = Pick<Graph, 'nodes' | 'inactive' | 'limitedSuggestions'> & {
  total: number
  nodeCount: number
  edgeCount: number
  nextOffset: number | null
  focus: { node: Node; edges: Edge[]; neighbors: Node[]; total: number; nextOffset: number | null } | null
  suggestions: NamedSuggestion[]
  dismissed: NamedSuggestion[]
  suggestionTotal: number
  dismissedTotal: number
  nextSuggestionOffset: number | null
}
export function graph(input:Input,state:State):Graph;
export function pageGraph(g:ReturnType<typeof graph>,query?:{q?:string;kind?:string;offset?:number;focus?:string;relation?:string;edgeOffset?:number;suggestionOffset?:number}):GraphPage;
export function mutate(state:State,g:ReturnType<typeof graph>,body:unknown,newId:string,now:string):State;
