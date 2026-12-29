import { textDigest } from './parallel-bundle.ts'
export const chapterVersion = 1
export const maxBook = 256000,
  partSize = 32000
export type Section = { ordinal: number; start: number; end: number; body: string; continued: boolean }
const splitsPair = (s: string, n: number) =>
  n < s.length &&
  n > 0 &&
  ((s.charCodeAt(n) >= 0xdc00 && s.charCodeAt(n) <= 0xdfff) || (s[n - 1] === '\r' && s[n] === '\n'))
export function splitBook(raw: string) {
  if (
    typeof raw !== 'string' ||
    raw.length > maxBook ||
    !raw.trim() ||
    /[\ud800-\udfff]/u.test(raw) ||
    raw.includes('\0')
  )
    throw Error('请使用有效的 Unicode 文本，每次最多 256,000 个 UTF-16 码元。')
  const rows: Section[] = []
  let start = 0
  while (start < raw.length) {
    let end = Math.min(raw.length, start + partSize)
    if (splitsPair(raw, end)) end--
    if (end < raw.length) {
      const cut = start + Math.floor(partSize * 0.55)
      const range = raw.slice(cut, end)
      const heads = Array.from(
        range.matchAll(
          /(?:\r\n|\r|\n)(?=[ \t]*(?:第.{1,12}[章節节回部卷]|chapter\s+[a-z0-9]+\b|#{1,3}\s))/gi,
        ),
      )
      const head = heads.at(-1)
      if (head) end = cut + head.index! + head[0].length
      else {
        const newline = Math.max(range.lastIndexOf('\n'), range.lastIndexOf('\r'))
        if (newline >= 0) end = cut + newline + 1
      }
      // Include a short whitespace-only tail when possible by moving its
      // boundary back into the preceding text. Never discard an empty suffix.
      if (!raw.slice(end).trim()) {
        const nonSpace = raw.slice(start, end).trimEnd()
        end = start + nonSpace.length - 1
        if (splitsPair(raw, end)) end--
        if (raw.length - end > partSize) throw Error('连续空白超过单卷限制，请检查原件。')
      }
    }
    const body = raw.slice(start, end)
    if (!body.trim() || end <= start || body.length > partSize) throw Error('此处分卷只含空白，请核对原件。')
    rows.push({
      ordinal: rows.length + 1,
      start,
      end,
      body,
      continued: start > 0 && !/[\r\n]/.test(raw[start - 1]),
    })
    start = end
  }
  if (rows.map((r) => r.body).join('') !== raw) throw Error('分卷未能完整还原原文。')
  return rows
}
export async function planBook(body: string) {
  const rows = splitBook(body)
  const [digest, ...digests] = await Promise.all([
    textDigest(body),
    ...rows.map((row) => textDigest(row.body)),
  ])
  return {
    version: chapterVersion,
    digest,
    units: body.length,
    parts: rows.map((row, i) => ({ ...row, digest: digests[i] })),
  }
}
