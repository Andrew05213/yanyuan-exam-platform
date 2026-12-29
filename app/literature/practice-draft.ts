import type { Material } from './materials'
import { noteId, type Entry } from './notes.ts'

export type Round = {
  id: string
  evidence: string
  answer: string
  feedback: string
  revision: string
}
export function newRound(): Round {
  return { id: 'note_' + crypto.randomUUID(), evidence: '', answer: '', feedback: '', revision: '' }
}

export function roundContent(work: Material, round: Round) {
  return [
    work.question,
    '资料来源：' + work.source,
    '我的依据：' + round.evidence,
    '首次回答：' + round.answer,
    round.feedback && 'AI 反馈：' + round.feedback,
    round.revision && '复练回答：' + round.revision,
  ].filter(Boolean).join('\n\n')
}

type Repair = { before: string; after: string | null }
type Recovery = { round: Round; notice: string; repair?: Repair }
type Local = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
export function recoverRound(read: () => string | null, work: Material, previous: Entry[]): Recovery {
  const blank = { round: newRound(), notice: '' }
  try {
    const raw = read()
    if (!raw) return blank
    const old = JSON.parse(raw)
    if (
      old?.question !== work.question ||
      !noteId(old.id) ||
      ![old.evidence, old.answer, old.feedback, old.revision].every((value) => typeof value === 'string')
    ) return blank
    const saved = previous.find((note) => note.id === old.id)
    if (saved?.content === roundContent(work, old))
      return { ...blank, repair: { before: raw, after: null } }
    // A modified copy of an already saved round is a new attempt.
    const id = saved || old.noteVersion > 0 ? blank.round.id : old.id
    const round: Round = {
      id, evidence: old.evidence, answer: old.answer, feedback: old.feedback, revision: old.revision,
    }
    const repair = old.id === id ? undefined : {
      before: raw,
      after: JSON.stringify({ question: work.question, ...round }),
    }
    return { round, notice: '已恢复这道题的本机作答。', repair }
  } catch {
    return { ...blank, notice: '本机草稿读取失败，可手动保存作答。' }
  }
}

// A second tab or a dictation event can write a newer value while a save is pending.
export function repairRound(storage: Local, key: string, repair: Repair) {
  if (storage.getItem(key) !== repair.before) return
  if (repair.after === null) storage.removeItem(key)
  else storage.setItem(key, repair.after)
}

export function retireRound(storage: Local, key: string, work: Material, round: Round) {
  const saved = JSON.parse(storage.getItem(key) || 'null')
  if (
    saved?.question === work.question && saved.id === round.id &&
    saved.evidence === round.evidence && saved.answer === round.answer &&
    saved.feedback === round.feedback && saved.revision === round.revision
  ) storage.removeItem(key)
}
