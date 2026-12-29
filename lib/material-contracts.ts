import catalog from '../public/difficulty.json'
import type { communityMaterials } from '../db/schema'
import { isList, isRecord, isSafeInteger } from './study-contracts.ts'

type Catalog = Record<string, ReadonlyArray<{ id: string }>>
type MaterialRow = Omit<typeof communityMaterials.$inferSelect, 'payload'> & { payload: unknown }
type MaterialQuestion = {
  id: number
  sourceNumber: number
  stem: string
  analysis: string
  tag: string
} & (
  | { kind: 'mc'; options: string[]; answer: string }
  | { kind: 'fill'; accepted: string[] }
  | { kind: 'order'; paragraphs: Record<string, string>; accepted: string[] }
  | { kind: 'writing' | 'translation'; text: string; reference: string }
)

function listed(groups: Catalog, subject: string, id: unknown): id is string {
  return Object.hasOwn(groups, subject) && groups[subject].some((entry) => entry.id === id)
}

function field(value: unknown, max: number, required = true) {
  if (typeof value !== 'string' || value.length > max || (required && !value.trim()))
    throw Error('资料文字缺失或超过长度限制。')
  return value.trim()
}

function question(q: unknown, id: number, section: string): MaterialQuestion {
  if (!isRecord(q)) throw Error('资料题目格式不完整。')
  const kind = q.kind || 'mc'
  const base = {
    id,
    sourceNumber: id,
    kind,
    stem: field(q.stem, 6000),
    analysis: field(q.analysis, 12000),
    tag: field(q.tag || '用户分享', 100),
  }
  if (kind === 'mc') {
    if (!isList(q.options) || q.options.length !== 4 || typeof q.answer !== 'string' || !/^[A-D]$/.test(q.answer))
      throw Error('选择题须有四个选项和一个A—D答案。')
    return { ...base, kind, options: q.options.map((v) => field(v, 4000)), answer: q.answer }
  }
  if (kind === 'fill') {
    if (!isList(q.accepted) || !q.accepted.length || q.accepted.length > 12)
      throw Error('填空题须提供可接受答案。')
    return { ...base, kind, accepted: q.accepted.map((v) => field(v, 300)) }
  }
  if (kind === 'order') {
    if (!isRecord(q.paragraphs)) throw Error('排序题须提供 A–H 段落。')
    const keys = Object.keys(q.paragraphs)
    if (keys.length < 3 || keys.length > 8 || keys.some((k) => !/^[A-H]$/.test(k)))
      throw Error('排序题须提供 A–H 段落。')
    const paragraphs = Object.fromEntries(Object.entries(q.paragraphs).map(([k, v]) => [k, field(v, 8000)]))
    const letters = keys.sort().join('')
    const validAnswer = (answer: unknown): answer is string => {
      if (typeof answer !== 'string') return false
      if (section === 'gap-seven')
        return letters === 'ABCDEFG' && /^[A-G]{5}$/.test(answer) && new Set(answer).size === 5
      return answer.split('').sort().join('') === letters
    }
    if (!isList(q.accepted) || !q.accepted.length || !q.accepted.every(validAnswer))
      throw Error(section === 'gap-seven' ? '七选五须提供七个选项，答案为五个不同字母。' : '排序答案须恰好使用所有段落字母。')
    return { ...base, kind, paragraphs, accepted: q.accepted }
  }
  if (kind === 'writing' || kind === 'translation')
    return { ...base, kind, text: field(q.text || '', 20000, false), reference: field(q.reference || '', 20000, false) }
  throw Error('不支持的题型。')
}

function expectedKind(section: string) {
  if (['fill', 'correction'].includes(section)) return 'fill'
  if (['ordering', 'gap-seven'].includes(section)) return 'order'
  if (section === 'writing') return 'writing'
  if (['translation', 'zh-en', 'en-zh'].includes(section)) return 'translation'
  return 'mc'
}

const fileId = (id: unknown): id is string => typeof id === 'string' && /^material-file-[a-f0-9-]{36}$/.test(id)
export function validateMaterial(body: unknown) {
  if (!isRecord(body)) throw Error('请选择有效的科目、部分和难度档位。')
  const { subject, section, tier, rights, fileIds } = body
  if (typeof subject !== 'string' || !listed(catalog.sections, subject, section) || !listed(catalog.tiers, subject, tier))
    throw Error('请选择有效的科目、部分和难度档位。')
  const title = field(body.title, 150),
    authorAlias = field(body.authorAlias || '学习者', 40),
    text = field(body.text || '', 60000, false),
    source = field(body.source, 500),
    sourceUrl = field(body.sourceUrl || '', 1000, false),
    reason = field(body.reason, 1000)
  if (sourceUrl && new URL(sourceUrl).protocol !== 'https:') throw Error('来源链接请使用https。')
  if (typeof rights !== 'string' || !['original', 'permission', 'public-domain'].includes(rights) || body.shareConfirmed !== true)
    throw Error('请确认资料使用权限，以及主动发布到共享区的范围。')
  if (!isList(body.questions) || body.questions.length > 50)
    throw Error('每份资料最多50题，也可以仅分享原始资料。')
  if (!isList(fileIds) || fileIds.length > 6 || !fileIds.every(fileId)) throw Error('资料附件信息不完整。')
  if (!text && !body.questions.length && !fileIds.length) throw Error('请至少提供正文、题目或附件。')
  const expected = expectedKind(section)
  const questions = body.questions.map((raw, i) => {
    const item = question(raw, i + 1, section)
    if (item.kind !== expected) throw Error('题型与所选部分不符，请按部分分别发布。')
    return item
  })
  if (['reading', 'cloze', 'gap-seven', 'modern', 'classical', 'poem'].includes(section) && questions.length && !text)
    throw Error('阅读、完形和语文题组须附完整配套正文。')
  if (section === 'gap-seven' && questions.length &&
      (questions.length !== 1 || [...text.matchAll(/\[(\d+)\]/g)].map((m) => m[1]).join(',') !== '1,2,3,4,5'))
    throw Error('七选五须有一个题组，正文按顺序包含[1]至[5]。')
  if (section === 'cloze' && questions.length) {
    const blanks = [...text.matchAll(/\[(\d+)\]/g)].map((m) => Number(m[1]))
    if (new Set(blanks).size !== questions.length || questions.some((q) => !blanks.includes(q.id)))
      throw Error('完形空号须从[1]开始，与题目一一对应。')
  }
  return {
    title, authorAlias, subject, section, tier,
    payload: { schema: 1, text, source, sourceUrl, reason, rights, questions, fileIds, sharedAt: new Date().toISOString() },
  }
}

export function publicMaterial(row: MaterialRow) {
  const { id, title, subject, section, tier, revision, createdAt, updatedAt } = row
  const p: unknown = typeof row.payload === 'string' ? JSON.parse(row.payload) : row.payload
  if (!isRecord(p) || !isList(p.questions) || typeof p.text !== 'string')
    throw Error('资料内容不完整。')
  const questions = p.questions.map((item) => {
    if (!isRecord(item) || !isSafeInteger(item.id)) throw Error('资料题目格式不完整。')
    return { ...item, id: item.id }
  })
  // Only public fields may cross this boundary, even for older stored payloads.
  return {
    id, title, subject, section, tier, revision, createdAt, updatedAt,
    active: !!row.active,
    schema: p.schema, text: p.text, source: p.source, sourceUrl: p.sourceUrl, reason: p.reason,
    rights: p.rights, questions, fileIds: p.fileIds, sharedAt: p.sharedAt,
    authorAlias: '学习者-' + id.replace(/^material-/, '').slice(0, 8),
  }
}

export function materialUnit(row: MaterialRow) {
  const p = publicMaterial(row)
  if (!p.active || !p.questions.length) return null
  const id = 'community:' + p.id + ':r' + p.revision
  return {
    id, subject: p.subject, section: p.section, tier: p.tier,
    classificationStatus: '上传者自标，未审核', reason: p.reason, title: p.title, text: p.text,
    paragraphs: p.text ? p.text.split(/\n\s*\n/) : [],
    source: p.source + ' · 分享者：' + p.authorAlias, sourceUrl: p.sourceUrl,
    materialId: id, communityId: p.id,
    questions: p.questions.map((q) => ({ ...q, sourceId: id + ':' + q.id })),
  }
}

// Passage tasks remain whole; individual-question sections count actual questions.
export function materialUnits(row: MaterialRow) {
  const unit = materialUnit(row)
  if (!unit) return []
  if (['reading', 'cloze', 'ordering', 'gap-seven', 'modern', 'classical', 'poem'].includes(unit.section))
    return [unit]
  return unit.questions.map((q) => ({
    ...unit, id: unit.id + ':q' + q.id, materialId: unit.id + ':q' + q.id, questions: [q],
  }))
}
