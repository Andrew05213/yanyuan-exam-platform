import { isList, isRecord, isSafeInteger } from './value-guards.ts'
export { isList, isRecord, isSafeInteger }

export const WRITING_DIMENSIONS = [
  { name: '审题与内容完成度', max: 20 },
  { name: '论证与逻辑', max: 25 },
  { name: '结构与衔接', max: 15 },
  { name: '语法与句法', max: 20 },
  { name: '词汇与表达', max: 15 },
  { name: '拼写、标点与格式', max: 5 },
]
export const normalizeText = (value: string) => value.replace(/\s+/g, ' ').trim()
export async function textHash(text: string) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(bytes)].map((n) => n.toString(16).padStart(2, '0')).join('')
}
type Review = Record<string, unknown> & {
  total: number | null
  dimensions: { name: string; max: number; reason: string; score: number | null }[]
}
export function validateReview(review: unknown, originalText: string): asserts review is Review {
  if (
    !isRecord(review) ||
    !isList(review.sentences) ||
    !review.sentences.length ||
    !isList(review.dimensions) ||
    review.dimensions.length !== 6
  )
    throw Error('批改须包含逐句分析与六维评分。')
  const fields = ['original', 'languageIssue', 'logicIssue', 'minimalEdit', 'matureExpression']
  const originals = review.sentences.map((sentence) => {
    if (!isRecord(sentence) || fields.some((f) => typeof sentence[f] !== 'string' || !sentence[f].trim()))
      throw Error('每句须有原句、语言诊断、逻辑诊断、最小修改和成熟表达。')
    return sentence.original
  })
  if (normalizeText(originals.join(' ')) !== normalizeText(originalText))
    throw Error('逐句批改未完整覆盖当前原稿，或原句被擅自改写；请保留原稿每一句与拼写。')
  let sum = 0,
    partial = false
  for (let i = 0; i < 6; i++) {
    const d = review.dimensions[i],
      spec = WRITING_DIMENSIONS[i]
    if (!isRecord(d) || d.name !== spec.name || d.max !== spec.max || typeof d.reason !== 'string')
      throw Error('请使用约定的六维百分制评分表，并写明各项依据。')
    if (d.score === null) {
      partial = true
      continue
    }
    if (typeof d.score !== 'number' || !Number.isFinite(d.score) || d.score < 0 || d.score > spec.max) throw Error('评分超出本项满分范围。')
    sum += d.score
  }
  if (partial ? review.total !== null : review.total !== sum)
    throw Error('总分须等于六项实际得分之和；信息不足时须标为暂评或不计完整总分。')
  if (
    !isList(review.priorities) ||
    review.priorities.length !== 3 ||
    !isList(review.vocabulary) ||
    !isList(review.paragraphs) ||
    typeof review.optimizedText !== 'string' ||
    typeof review.summary !== 'string'
  )
    throw Error('批改还须包含最需改的三项、段落论证、词块和优化全文。')
}
export function reviseUnverifiedTranscription(previous: unknown, payload: unknown) {
  if (!isRecord(payload)) throw Error('作文原稿或图片信息不完整。')
  if (
    isRecord(previous) &&
    isRecord(previous.firstReview) &&
    previous.firstReview.total === null &&
    !previous.textConfirmed &&
    payload.originalText !== previous.originalText
  ) {
    const snapshot = {
      originalText: previous.originalText,
      firstReview: previous.firstReview,
      latestReview: previous.latestReview || null,
      reviews: previous.reviews || [],
      images: previous.images,
    }
    const history = previous.transcriptionHistory ?? []
    if (!isList(history)) throw Error('原稿校对历史格式不完整。')
    const next: Record<string, unknown> = {
      ...payload,
      transcriptionHistory: [...history, snapshot],
      reviews: [],
      textConfirmed: false,
      verification: '等待核对',
      status: 'transcription-check',
    }
    delete next.firstReview
    delete next.latestReview
    return next
  }
  return payload
}
export function validateStudyPayload(kind: string, payload: unknown, prior?: unknown, allowAi = false) {
  if (!isRecord(payload)) throw Error('学习档案内容不完整。')
  const existingPayload = isRecord(prior) ? prior : undefined
  if (!allowAi) {
    if (
      kind === 'oral-attempt' &&
      payload.aiAssessment &&
      JSON.stringify(payload.aiAssessment) !== JSON.stringify(existingPayload?.aiAssessment)
    )
      throw Error('AI 批改结果须由服务端写入。')
    if (kind === 'written-attempt' && payload.aiGrades) {
      const grades = isRecord(existingPayload?.aiGrades) ? existingPayload.aiGrades : undefined
      if (
        !isRecord(payload.aiGrades) ||
        Object.entries(payload.aiGrades).some(([k, v]) => JSON.stringify(v) !== JSON.stringify(grades?.[k]))
      )
        throw Error('AI 批改结果须由服务端写入。')
    }
  }
  if (kind === 'essay') {
    if (
      typeof payload.originalText !== 'string' ||
      payload.originalText.length > 40000 ||
      !isList(payload.images) ||
      payload.images.length > 12 ||
      payload.images.some((p) => !isRecord(p) || typeof p.id !== 'string' || !/^asset-[a-f0-9-]{36}$/.test(p.id))
    )
      throw Error('作文原稿或图片信息不完整。')
    const oldHistory = existingPayload?.transcriptionHistory || [],
      history = payload.transcriptionHistory || []
    if (!isList(oldHistory) || !isList(history) || history.length > 30) throw Error('原稿校对历史格式不完整。 ')
    const changed = !!existingPayload && payload.originalText !== existingPayload.originalText
    const provisional =
      isRecord(existingPayload?.firstReview) &&
      existingPayload.firstReview.total === null &&
      !existingPayload.textConfirmed
    const snapshot =
      provisional && changed
        ? {
            originalText: existingPayload.originalText,
            firstReview: existingPayload.firstReview,
            latestReview: existingPayload.latestReview || null,
            reviews: existingPayload.reviews || [],
            images: existingPayload.images,
          }
        : null
    const expected = snapshot ? [...oldHistory, snapshot] : oldHistory
    if (JSON.stringify(history) !== JSON.stringify(expected)) throw Error('原稿校对历史须保留，不能改写。')
    if (existingPayload?.firstReview && changed && !provisional)
      throw Error('这份原稿已有首次评分。请把修改稿另存为新练习，保留首次原稿与成绩。')
    const reviews = payload.reviews ?? []
    if (!isList(reviews)) throw Error('批改历史格式不完整。请先导出原件。')
    if (
      snapshot &&
      (payload.firstReview || payload.latestReview || reviews.length || payload.textConfirmed)
    )
      throw Error('修改未核对原稿后，旧批改须归档，并重新核对后再评分。')
    if (payload.firstReview) validateReview(payload.firstReview, payload.originalText)
    if (payload.latestReview) validateReview(payload.latestReview, payload.originalText)
    if (
      !payload.textConfirmed &&
      [payload.firstReview, payload.latestReview, ...reviews].some(
        (r) => r && (!isRecord(r) || r.total !== null),
      )
    )
      throw Error('原稿尚未核对，不得保存完整总分。')
    if (
      existingPayload?.firstReview &&
      !snapshot &&
      JSON.stringify(payload.firstReview) !== JSON.stringify(existingPayload.firstReview)
    )
      throw Error('首次批改记录须保留；后续复评写入新的复评记录。')
  }
  if (kind === 'preset' && (!payload.config || typeof payload.name !== 'string'))
    throw Error('预设名称或配置不完整。')
  if (
    kind === 'error-set' &&
    (!isList(payload.entries) ||
      payload.entries.length < 1 ||
      payload.entries.length > 200 ||
      !payload.packet)
  )
    throw Error('错题档案内容不完整。')
  if (kind === 'review-attempt' && (!payload.parentId || !payload.answers))
    throw Error('复习记录须关联原错题档案。')
}
export function reviewTemplate() {
  return {
    sourceHash: '从get_essay返回值原样复制',
    reviewer: 'ChatGPT 当前对话',
    summary: '仅评价原稿；题目缺失时说明审题暂评。',
    dimensions: WRITING_DIMENSIONS.map((d) => ({ ...d, score: null, reason: '结合原稿说明' })),
    total: null,
    priorities: ['最需改的第一项', '第二项', '第三项'],
    sentences: [
      {
        original: '逐句完整复制原稿，保留错误',
        languageIssue: '错误、可提升或语言基本正确',
        logicIssue: '句子作用与具体论证问题；没有问题则说明',
        minimalEdit: '最小必要修改',
        matureExpression: '自然成熟表达；新增推理需说明',
      },
    ],
    paragraphs: [
      {
        index: 1,
        role: '本段作用',
        chain: '主张→机制→例子→回扣',
        gap: '缺失环节或逻辑成立',
        fix: '具体补链建议',
      },
    ],
    vocabulary: [
      {
        original: '原表达',
        recommended: '可迁移词块',
        meaning: '中文释义',
        condition: '搭配与适用条件',
        example: '在本题中的英文例句',
      },
    ],
    optimizedText: '保留原稿立场、遵守原题字数的英文优化全文',
    optimizedWordCount: 0,
    nextSteps: ['下一篇可执行目标'],
    provisional: true,
  }
}

// The public archive endpoint can save the student's text and metadata.
// Critiques are only appended by the dedicated review services.
export function verifyEssayEdit(next: unknown, prior?: unknown) {
  if (!isRecord(next) || typeof next.originalText !== 'string') throw Error('作文原稿或图片信息不完整。')
  const previous = isRecord(prior) ? prior : undefined
  if (next.textConfirmed != null && typeof next.textConfirmed !== 'boolean')
    throw Error('请确认原稿核对状态。')
  if (
    next.textConfirmed === true &&
    next.originalText.includes('[辨认不清]') &&
    (previous?.textConfirmed !== true || previous.originalText !== next.originalText)
  )
    throw Error('原稿仍有辨认不清的内容，请先核对。')
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
  const reset =
    isRecord(previous?.firstReview) &&
    previous.firstReview.total === null &&
    !previous.textConfirmed &&
    next.originalText !== previous.originalText
  if (
    !reset &&
    (!same(next.firstReview ?? null, previous?.firstReview ?? null) ||
      !same(next.latestReview ?? null, previous?.latestReview ?? null) ||
      !same(next.reviews ?? [], previous?.reviews ?? []))
  )
    throw Error('请通过批改入口追加评语，原稿保存不能改写历史。')
  if (previous?.firstReview) {
    const locked = ['kind', 'prompt', 'wordLimit', 'parentPacketId', 'questionId', 'images']
    if (locked.some((k) => !same(next[k] ?? '', previous[k] ?? '')))
      throw Error('已有批改的题目和照片须保留。请将修改稿另存为新练习。')
  }
}

export function appendEssayReview(p: unknown, completed: unknown) {
  if (!isRecord(p) || !isRecord(completed)) throw Error('批改内容不完整。')
  if (p.reviews != null && !isList(p.reviews)) throw Error('批改历史格式不完整。请先导出原件。')
  const updated = {
    ...p,
    firstReview: p.firstReview || completed,
    latestReview: completed,
    reviews: [...(p.reviews || []), completed],
    status: 'reviewed',
  }
  // Do not silently discard earlier critiques to make space for this one.
  if (new TextEncoder().encode(JSON.stringify(updated)).length > 990000)
    throw Error('本档案已接近容量上限。历史批改保持不变，请导出后另存新练习。')
  return updated
}
