import { domainEntity } from '../../app/literature/atlas/network'
import { AccessError } from '../user-access'
import { changeHypotheses } from './hypotheses'
import { blank, invalid, missing, ref, str, type Bench, type Db, type Project } from './model'
import { checkArchive, createReport } from './reports'
import { sourceResolver } from './sources'

export async function benchChange(
  db: Db,
  p: Project,
  b: Record<string, unknown>,
  origin: string,
  reportCount = p.workbench?.reports.length ?? 0,
): Promise<Bench> {
  if (p.status !== 'active') throw new AccessError('请恢复项目后编辑。', 409)
  const state = p.workbench ?? blank()
  const owner = p.ownerId,
    lookup = sourceResolver(db, owner)
  switch (b.action) {
    case 'bench-attach-source': {
      const ptr = ref(b.source),
        current = state.materials ?? []
      await lookup(ptr)
      if (current.some((item) => JSON.stringify(item) === JSON.stringify(ptr))) return state
      if (current.length >= 20) throw invalid('每个项目最多直接关联 20 份资料。')
      return { ...state, materials: [...current, ptr] }
    }
    case 'bench-detach-source':
      return {
        ...state,
        materials: (state.materials ?? []).filter(
          (item) => JSON.stringify(item) !== JSON.stringify(ref(b.source)),
        ),
      }
    case 'bench-attach-entity': {
      const entity = str(b.entity, 200, true)
      if (!domainEntity(entity)) throw missing()
      const current = state.entities ?? []
      if (!current.includes(entity) && current.length >= 30) throw invalid('每个项目最多关联 30 个文学实体。')
      return { ...state, entities: Array.from(new Set([...current, entity])) }
    }
    case 'bench-detach-entity':
      return { ...state, entities: (state.entities ?? []).filter((id) => id !== b.entity) }
    case 'bench-plan':
      return {
        ...state,
        theme: str(b.theme, 160),
        purpose: str(b.purpose, 1600),
        plan: str(b.plan, 2400),
        progress: str(b.progress, 1200),
      }
    case 'bench-review': {
      const ptr = ref(b.source),
        found = await lookup(ptr)
      const key = JSON.stringify(ptr),
        rest = state.review.filter((r) => JSON.stringify(r.source) !== key)
      if (rest.length >= 20) throw invalid('每个项目最多 20 条文献综述。')
      return {
        ...state,
        review: [
          ...rest,
          {
            source: ptr,
            version: found.version,
            view: str(b.view, 1000, true),
            locator: str(b.locator, 240),
            relevance: str(b.relevance, 700),
            evaluation: str(b.evaluation, 700),
          },
        ],
      }
    }
    case 'bench-unlink-review':
      return {
        ...state,
        review: state.review.filter((r) => JSON.stringify(r.source) !== JSON.stringify(ref(b.source))),
      }
    case 'bench-hypothesis':
    case 'bench-update-hypothesis':
    case 'bench-from-reading':
    case 'bench-evidence':
    case 'bench-remove-evidence':
    case 'bench-drop-hypothesis':
      return changeHypotheses(state, owner, lookup, b)
    case 'bench-draft':
      return {
        ...state,
        draft: {
          background: str(b.background, 2400),
          method: str(b.method, 2400),
          limitations: str(b.limitations, 1800),
          conclusion: str(b.conclusion, 2400),
        },
      }
    case 'bench-archive': {
      const snapshot = await createReport(db, p, owner, origin)
      if (reportCount >= 10) throw invalid('每个项目最多保存 10 个报告版本。')
      const archive = { ...snapshot, id: crypto.randomUUID(), at: new Date().toISOString() }
      const reviewed = await checkArchive(db, owner, archive)
      return { ...state, reports: [{ ...archive, report: reviewed }, ...state.reports] }
    }
    default:
      throw invalid('研究工作台操作无效。')
  }
}
