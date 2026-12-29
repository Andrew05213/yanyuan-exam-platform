import { isList, isRecord, isSafeInteger } from './value-guards.ts'

export const categories = {
  all: '全部资料', questions: '站内分级题库', bank: '我的 AI 题库', literature: '文学作品',
  'literary-entities': '文学知识实体', 'digital-texts': '私人数字文献', 'literary-relations': '文学知识关系',
  admissions: '保送招生资料', notes: '私人笔记', mistakes: '错题', archives: '学习档案',
  references: '学术文献', projects: '研究项目', imports: '导入试卷',
}
type Category = Exclude<keyof typeof categories, 'all'>
type Hit = { id: string; title: string; description: string; href: string; action?: string; stems?: string[] }
export type SearchGroup = { category: Category; items: Hit[]; next: number | null }

export function safeDestination(href: unknown, origin: string) {
  if (typeof href !== 'string' || !href.startsWith('/') || href.startsWith('//')) return null
  try {
    const url = new URL(href, origin)
    if (url.origin !== origin || url.pathname.startsWith('//')) return null
    return url.pathname + url.search + url.hash
  } catch {
    return null
  }
}

function validHit(item: unknown): item is Hit {
  return isRecord(item) && typeof item.id === 'string' && typeof item.title === 'string' &&
    typeof item.description === 'string' && typeof item.href === 'string' &&
    (item.action === undefined || typeof item.action === 'string') &&
    (item.stems === undefined || (isList(item.stems) && item.stems.every(s => typeof s === 'string')))
}
function isGroup(value: unknown): value is SearchGroup {
  return isRecord(value) && typeof value.category === 'string' && value.category !== 'all' &&
    Object.hasOwn(categories, value.category) && isList(value.items) && value.items.every(validHit) &&
    (value.next === null || (isSafeInteger(value.next) && value.next > 0))
}

export function searchGroups(value: unknown) {
  if (!isRecord(value) || !isList(value.groups) || !value.groups.every(isGroup) ||
      new Set(value.groups.map(group => group.category)).size !== value.groups.length)
    throw Error('检索结果格式不完整。')
  return value.groups
}

export function appendPage(current: SearchGroup[], target: SearchGroup, page: SearchGroup[]) {
  if (page.length !== 1 || page[0].category !== target.category || target.next === null ||
      (page[0].next !== null && page[0].next <= target.next))
    throw Error('检索分页已过期，请重新搜索。')
  const ids = new Set(target.items.map(item => item.id))
  const items = [...target.items, ...page[0].items.filter(item => !ids.has(item.id))]
  return current.map(group => group === target ? { ...page[0], items } : group)
}
