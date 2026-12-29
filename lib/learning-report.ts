import { objective, evaluateSubjective, scoringVersion } from './study-scoring.ts'
type MistakeSource = { id: string; kind: string; qid?: number; date: string }
type RecordRow = { id: string; kind: string; updatedAt: string; createdAt?: string; payload: any }
function reviewResponse(entry: any, answer: unknown, subject?: string) {
  const q = entry?.question
  if (!q) return null
  const source = ['fill', 'order'].includes(q.kind) ? q : { ...q, answer: entry.correct ?? q.answer }
  return objective(source, answer, subject)
}
const time = (r: RecordRow) => {
  const p = r.payload || {},
    v = r.kind === 'error-set' ? p.reportedAt : r.kind === 'review-attempt' ? p.reviewedAt : p.completedAt
  return r.createdAt || (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(v) ? v : r.updatedAt)
}
const questionKey = (q: any, p: any, b: any = {}) =>
  JSON.stringify([
    p.subject || '未标注科目',
    q.sourceId || [b.text || '', q.id],
    q.stem || '',
    q.answer || q.accepted || '',
  ])
const validId = (v: unknown): v is string => typeof v === 'string' && /^[a-zA-Z0-9_-]{1,100}$/.test(v)
const bucket = () => ({ answered: 0, correct: 0 })
type TrendPoint = {
  id: string
  date: string
  type: string
  language: string
  reviewer: string
  score: number | null
  latest: number | null
  reviewDate: string | null
}
const validScore = (v: unknown): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 100
const short = (v: unknown, fallback: string) =>
  typeof v === 'string' && v.trim() ? v.trim().slice(0, 100) : fallback
function oralRating(p: any): number | null {
  const max = [30, 25, 20, 15, 10]
  if (!Array.isArray(p.ratings) || p.ratings.length !== max.length) return null
  const values = p.ratings.map((v: any, i: number) =>
    typeof v === 'number' || (typeof v === 'string' && /^\d{1,3}$/.test(v)) ? Number(v) : NaN,
  )
  if (values.some((v: number, i: number) => !Number.isInteger(v) || v < 0 || v > max[i])) return null
  const total = values.reduce((n: number, v: number) => n + v, 0)
  return p.total === total ? total : null
}
function essayRating(review: any, confirmed: boolean): number | null {
  if (
    !confirmed ||
    !review ||
    !validScore(review.total) ||
    review.provisional === true ||
    !Array.isArray(review.dimensions) ||
    review.dimensions.length !== 6
  )
    return null
  const max = [20, 25, 15, 20, 15, 5]
  if (
    review.dimensions.some(
      (d: any, i: number) =>
        d?.max !== max[i] ||
        typeof d.score !== 'number' ||
        !Number.isFinite(d.score) ||
        d.score < 0 ||
        d.score > d.max,
    )
  )
    return null
  return review.dimensions.reduce((n: number, d: any) => n + d.score, 0) === review.total
    ? review.total
    : null
}
function performanceTrends(ordered: RecordRow[]) {
  const oral: TrendPoint[] = [],
    oralAI: TrendPoint[] = [],
    essay: TrendPoint[] = []
  let oralRecords = 0,
    essayRecords = 0
  for (const r of ordered) {
    if (!validId(r.id)) continue
    const p = r.payload || {},
      date = time(r)
    if (r.kind === 'oral-attempt') {
      oralRecords++
      const base = {
        id: r.id,
        date,
        type: short(p.item?.type, '未标注题型'),
        language: short(p.item?.language, '未标注语种'),
        reviewDate: null,
      }
      const score = oralRating(p)
      oral.push({ ...base, reviewer: short(p.reviewer, '来源未标注'), score, latest: null })
      const g = p.aiAssessment
      const ai =
        typeof p.answer === 'string' &&
        p.answer.trim() &&
        g?.answer === p.answer &&
        validScore(g.assessment?.score)
          ? g.assessment.score
          : null
      oralAI.push({ ...base, reviewer: '文字转写 AI', score: ai, latest: null })
    } else if (r.kind === 'essay') {
      essayRecords++
      const first = essayRating(p.firstReview, p.textConfirmed === true),
        latest = essayRating(p.latestReview, p.textConfirmed === true)
      essay.push({
        id: r.id,
        date,
        type: short(p.type || p.kind, '作文'),
        language: short(p.language, '未标注语种'),
        reviewer: short(p.firstReview?.reviewer, '来源未标注'),
        score: first,
        latest,
        reviewDate: typeof p.latestReview?.reviewedAt === 'string' ? p.latestReview.reviewedAt : null,
      })
    }
  }
  return {
    oralRecords,
    essayRecords,
    oralRated: oral.filter((x) => x.score !== null).length,
    oralAIRated: oralAI.filter((x) => x.score !== null).length,
    essayRated: essay.filter((x) => x.score !== null).length,
    oral: oral.slice(-30),
    oralAI: oralAI.slice(-30),
    essay: essay.slice(-30),
    limit: 30,
    note: '每份档案仅计一次。口试为当前保存的评分（可能覆盖此前评分），文字 AI 不评价发音；作文首次完整评分和同稿最新复评分列，暂评不补分。不跨语种、题型、评分人合并为能力趋势。',
  }
}

export function buildLearningReport(records: RecordRow[]) {
  const ordered = [...new Map(records.map((r) => [r.id, r])).values()].sort(
    (a, b) => time(a).localeCompare(time(b)) || a.id.localeCompare(b.id),
  )
  const visibleAttempts = new Set(ordered.filter((r) => r.kind === 'written-attempt').map((r) => r.id))
  const wrong = new Map<
      string,
      {
        tag: string
        subject: string
        observations: number
        lastSeen: string
        source: string
        sources: MistakeSource[]
      }
    >(),
    answered = new Set<string>()
  const errorSets = new Map<string, any>(),
    firstSeen = new Set<string>(),
    byTag = new Map<
      string,
      {
        subject: string
        tag: string
        first: { answered: number; correct: number }
        repeat: { answered: number; correct: number }
      }
    >()
  const first = bucket(),
    repeat = bucket(),
    all = bucket()
  let objectiveObservations = 0,
    correctObservations = 0,
    manualErrorObservations = 0,
    derivedOutsideWindow = 0,
    unanswered = 0,
    unscorable = 0
  const subjective = {
    manual: { count: 0, score: 0, max: 0 },
    ai: { count: 0, score: 0, max: 0 },
    pending: 0,
  }
  const byKind: Record<string, { answered: number; correct: number }> = Object.create(null)
  const subject = (p: any) => String(p.subject || '未标注科目').slice(0, 40),
    tag = (q: any) => String(q.tag || '未标注知识点').slice(0, 120)
  const key = (q: any, p: any, b: any = {}) => questionKey(q, p, b)
  const note = (q: any, p: any, occurred: string, r: RecordRow, b: any = {}) => {
    const k = key(q, p, b),
      old = wrong.get(k),
      sources = old?.sources || []
    if (validId(r.id) && !sources.some((s) => s.id === r.id)) {
      // Deep links accept validated numeric ids only on versioned papers.
      const qid =
        r.kind === 'written-attempt' &&
        p.schema === 2 &&
        Number.isSafeInteger(q.id) &&
        q.id >= 1 &&
        q.id <= 100
          ? q.id
          : undefined
      sources.unshift({ id: r.id, kind: r.kind, date: occurred, ...(qid ? { qid } : {}) })
    }
    wrong.set(k, {
      tag: tag(q),
      subject: subject(p),
      observations: (old?.observations || 0) + 1,
      lastSeen: occurred >= (old?.lastSeen || '') ? occurred : old!.lastSeen,
      source: r.id,
      sources: sources.slice(0, 5),
    })
  }
  for (const r of ordered) {
    const p = r.payload || {},
      occurred = time(r)
    if (r.kind === 'error-set' && Array.isArray(p.entries)) {
      errorSets.set(r.id, p)
      if (typeof p.sourceAttemptId === 'string' && visibleAttempts.has(p.sourceAttemptId)) continue
      for (const e of p.entries) {
        if (!e?.question) continue
        if (reviewResponse(e, e.selected, p.packet?.subject) !== false) continue
        if (p.sourceAttemptId) derivedOutsideWindow++
        else manualErrorObservations++
        note(e.question, p.packet || {}, occurred, r, e.context || {})
      }
    }
    if (r.kind !== 'written-attempt' || !p.packet || !p.answers || typeof p.answers !== 'object') continue
    for (const b of Array.isArray(p.packet.blocks) ? p.packet.blocks : [])
      for (const q of Array.isArray(b?.questions) ? b.questions : []) {
        if (!q) continue
        const answer = p.answers[q.id],
          kind = q.kind || 'mc'
        if (typeof answer !== 'string' || !answer.trim()) {
          unanswered++
          continue
        }
        if (['writing', 'translation'].includes(kind)) {
          const result = evaluateSubjective(
            q,
            b.text || '',
            answer,
            p.manualScores?.[q.id],
            p.aiGrades?.[q.id],
          )
          if ('score' in result) {
            const counts = subjective[result.source]
            counts.count++
            counts.max += q.points
            counts.score += result.score
          } else subjective.pending++
          continue
        }
        const good = objective(q, answer, subject(p.packet))
        if (good === null) {
          unscorable++
          continue
        }
        const k = key(q, p.packet, b)
        const repeated = firstSeen.has(k)
        firstSeen.add(k)
        answered.add(k)
        const tkey = JSON.stringify([subject(p.packet), tag(q)]),
          t = byTag.get(tkey) || {
            subject: subject(p.packet),
            tag: tag(q),
            first: bucket(),
            repeat: bucket(),
          }
        byTag.set(tkey, t)
        const breakdown = (byKind[kind] ??= bucket())
        for (const v of [all, repeated ? repeat : first, repeated ? t.repeat : t.first, breakdown]) {
          v.answered++
          if (good) v.correct++
        }
        if (kind === 'mc') {
          objectiveObservations++
          if (good) correctObservations++
        }
        if (!good) note(q, p.packet, occurred, r, b)
      }
  }
  const tags = new Map<
    string,
    {
      tag: string
      subject: string
      uniqueWrong: number
      observations: number
      lastSeen: string
      sources: MistakeSource[]
    }
  >()
  for (const w of wrong.values()) {
    const k = JSON.stringify([w.subject, w.tag]),
      t = tags.get(k) || {
        tag: w.tag,
        subject: w.subject,
        uniqueWrong: 0,
        observations: 0,
        lastSeen: '',
        sources: [],
      }
    t.uniqueWrong++
    t.observations += w.observations
    if (w.lastSeen > t.lastSeen) t.lastSeen = w.lastSeen
    t.sources = [...new Map([...w.sources, ...t.sources].map((s) => [s.id, s])).values()]
      .sort((x, y) => y.date.localeCompare(x.date) || y.id.localeCompare(x.id))
      .slice(0, 5)
    tags.set(k, t)
  }
  const latestReviews = new Map<string, RecordRow>()
  let unmatchedReviews = 0
  for (const r of ordered)
    if (r.kind === 'review-attempt') {
      // Ordered by creation. Editing an old reflection must not make it
      // supplant a newer round of answers in the learning report.
      if (errorSets.has(r.payload?.parentId)) latestReviews.set(r.payload.parentId, r)
      else unmatchedReviews++
    }
  const reviewHistory: {
    id: string
    parentId: string
    date: string
    correct: number
    answered: number
    total: number
    unanswered: number
    unscorable: number
  }[] = []
  let reviewAnswered = 0,
    reviewTotal = 0,
    reviewUnanswered = 0,
    reviewUnscorable = 0,
    reviewCorrect = 0
  for (const [id, r] of latestReviews) {
    const p = errorSets.get(id)
    const summary = {
      id: r.id,
      parentId: id,
      date: time(r),
      answered: 0,
      correct: 0,
      unanswered: 0,
      unscorable: 0,
      total: p.entries.length,
    }
    for (const e of p.entries) {
      if (!e?.question || e.qid == null) {
        summary.unscorable++
        continue
      }
      const answer = r.payload.answers?.[e.qid]
      if (answer == null || (typeof answer === 'string' && !answer.trim())) {
        summary.unanswered++
        continue
      }
      const result = reviewResponse(e, answer, p.packet?.subject)
      if (result === null) {
        summary.unscorable++
        continue
      }
      summary.answered++
      if (result) summary.correct++
    }
    reviewTotal += summary.total
    reviewUnanswered += summary.unanswered
    reviewUnscorable += summary.unscorable
    reviewAnswered += summary.answered
    reviewCorrect += summary.correct
    if (validId(id) && validId(r.id)) reviewHistory.push(summary)
  }
  return {
    scoringVersion,
    unscorable,
    uniqueWrong: wrong.size,
    repeatWrong: [...wrong.values()].filter((w) => w.observations > 1).length,
    objectiveObservations,
    correctObservations,
    uniqueAnswered: answered.size,
    reviewAnswered,
    reviewCorrect,
    reviewedSets: latestReviews.size,
    reviewSummary: {
      total: reviewTotal,
      unanswered: reviewUnanswered,
      unscorable: reviewUnscorable,
      unmatched: unmatchedReviews,
      history: reviewHistory
        .sort((x, y) => y.date.localeCompare(x.date) || y.id.localeCompare(x.id))
        .slice(0, 30),
    },
    derivedOutsideWindow,
    tagCount: tags.size,
    objective: { ...all, first, repeat, byKind, unanswered },
    subjective,
    manualErrorObservations,
    performance: performanceTrends(ordered),
    tags: [...tags.values()]
      .map((t) => ({
        ...t,
        ...(byTag.get(JSON.stringify([t.subject, t.tag])) || { first: bucket(), repeat: bucket() }),
      }))
      .sort(
        (a, b) =>
          b.uniqueWrong - a.uniqueWrong || b.observations - a.observations || a.tag.localeCompare(b.tag),
      )
      .slice(0, 30),
    evidence:
      '基于当前可读取的已保存作答与手动错题。首次指本次报告可见的最早一道题记录，并非保证历史首次；同题后续作答、错题复习、手动报错与人工/AI主观评分分别统计。未答题在试卷中得零分，诊断正确率只统计可核对的作答。重复报错可能来自同一次练习。',
  }
}
