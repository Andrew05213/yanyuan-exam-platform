import { AccessError } from '../user-access'

export const purposes = { support: '支持', counter: '反面', background: '背景' }
export type Purpose = keyof typeof purposes
export type QuoteSource = {
  title: string
  citation: string
  href: string
  text: string
  version: string
  canQuote: boolean
  ai: boolean
  offset?: number
  digest?: string
  revision?: number
}
export type Mark = { start: number; end: number; prefix: string; suffix: string }
const invalid = (m: string) => new AccessError(m, 400)
export const changed = () =>
  new AccessError('来源已变化或无法定位。请核对旧记录，重新选择现有来源和引文。', 409)
export function quoteText(raw: unknown) {
  if (typeof raw !== 'string' || raw.length > 1200 || /[\u0000\ud800-\udfff]/u.test(raw))
    throw invalid('引文须在 1200 个字符以内。')
  return raw.trim() ? raw : ''
}
export function purpose(raw: unknown): Purpose {
  if (raw !== 'support' && raw !== 'counter' && raw !== 'background')
    throw invalid('请选择支持、反面或背景。')
  return raw
}
function mark(source: QuoteSource, quote: string, index: number) {
  const base = source.offset ?? 0,
    start = base + index,
    end = start + quote.length
  let a = Math.max(0, index - 32),
    b = Math.min(source.text.length, index + quote.length + 32)
  const low = (n: number) => source.text.charCodeAt(n) >= 0xdc00 && source.text.charCodeAt(n) <= 0xdfff
  if (low(a)) a--
  if (low(b)) b++
  return {
    start,
    end,
    prefix: source.text.slice(a, index),
    suffix: source.text.slice(index + quote.length, b),
  }
}
// A page is bounded, but counting and validation use the complete source.
// Overlapping occurrences are different choices for the researcher.
export function quoteChoices(source: QuoteSource, raw: unknown, page: unknown = 0) {
  const quote = quoteText(raw)
  if (
    !source.canQuote ||
    !quote ||
    typeof page !== 'number' ||
    !Number.isSafeInteger(page) ||
    page < 0 ||
    page > 200000
  )
    throw invalid('请先选择可核对的笔记或原文，并填写逐字引文。')
  let index = -1,
    count = 0
  const choices: Mark[] = []
  while ((index = source.text.indexOf(quote, index + 1)) !== -1) {
    if (count >= page && choices.length < 12) choices.push(mark(source, quote, index))
    count++
  }
  return {
    quote,
    version: source.version,
    count,
    page,
    choices,
    next: count > page + choices.length ? page + choices.length : null,
  }
}
export function locate(source: QuoteSource, quote: string, start: unknown, version: unknown) {
  if (version !== undefined && version !== source.version) throw changed()
  if (!quote) {
    if (start !== undefined) throw invalid('引文不能为空。')
    return
  }
  if (!source.canQuote) throw invalid('来源不支持逐字引文。')
  if (start === undefined) {
    const matches = quoteChoices(source, quote)
    if (!matches.count) throw invalid('引文必须逐字出现在所选笔记或原文段落。')
    if (matches.count > 1) throw invalid('引文出现多次，请先核对并选择具体位置。')
    return matches.choices[0]
  }
  if (typeof start !== 'number' || !Number.isSafeInteger(start) || typeof version !== 'string')
    throw invalid('请重新核对来源和引文位置。')
  const index = start - (source.offset ?? 0)
  if (index < 0 || source.text.slice(index, index + quote.length) !== quote)
    throw invalid('选定位置与逐字引文不符。')
  return mark(source, quote, index)
}
export function checkedSpan(source: QuoteSource, ev: { version: string; quote: string; span?: Mark }) {
  if (source.version !== ev.version) throw changed()
  if (!ev.quote) return
  try {
    const span = locate(source, ev.quote, ev.span?.start, ev.version)
    if (
      !span ||
      (ev.span &&
        (span.end !== ev.span.end || span.prefix !== ev.span.prefix || span.suffix !== ev.span.suffix))
    )
      throw changed()
    return span
  } catch {
    throw changed()
  }
}
export function evidenceHref(source: QuoteSource, span?: Mark) {
  if (!span || !source.digest || !source.revision) return source.href
  const [path, fragment] = source.href.split('#')
  const q = new URLSearchParams({ from: String(span.start), to: String(span.end), digest: source.digest })
  if (fragment) q.set('noteRevision', String(source.revision))
  return path + (path.includes('?') ? '&' : '?') + q.toString() + (fragment ? '#' + fragment : '')
}
