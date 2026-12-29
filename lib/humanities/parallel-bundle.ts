import {
  parallelMethod,
  parallelReading,
  type ReadingText,
  type Protocol,
  type ParallelReading,
} from './parallel.ts'

export async function textDigest(value: string) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))
  return Array.from(new Uint8Array(bytes), (x) => x.toString(16).padStart(2, '0')).join('')
}
export const bundleFormat = 'hezhi-private-comparison/1' as const
export const methodNotes = [
  '以换行划分非空段，保留段内标点、缩进和原字形。字符数按 Unicode 码点计算，换行和全空白段除外。',
  '逐段从左至右检索完整字串。区分大小写、繁简和全半角，不跨行，不重复计算重叠处。计数含全部命中，每词每份文本列出前 20 处。',
  '段号从 1 开始。位置是原文 UTF-16 码元偏移，从 0 开始，结束位置不含在选段内。',
  '选段范围涵盖所有列入分组的段落，包括建议对应的段落。全文范围涵盖当前保存的整份资料，节选无法代表整部作品。',
  '机器只能复算计数和核验定位。对齐、缺译判断、假设、引文用途与批注均由记录者负责，不据此推断影响。',
]
export async function computeReading(docs: ReadingText[], proposal: Protocol) {
  const reading = parallelReading(docs, proposal)
  const hashes = await Promise.all(docs.map((d) => textDigest(d.body)))
  if (!hashes.every((h, i) => h === docs[i].digest)) throw Error('原文内容与版本摘要不符。')
  return reading
}
export async function readingDigest(reading: ParallelReading) {
  return textDigest(JSON.stringify(reading))
}
type Stamp = { run: string; createdAt: string }
// Restrict exports to the bibliography and the material the reader opted
// into reproducing. Do not serialize storage rows or file/note references.
export async function readingBundle(stamp: Stamp, docs: ReadingText[], result: ParallelReading) {
  if (
    typeof stamp.run !== 'string' ||
    !/^cmp-[A-Za-z0-9_-]{16,72}$/.test(stamp.run) ||
    typeof stamp.createdAt !== 'string' ||
    !Number.isFinite(Date.parse(stamp.createdAt)) ||
    new Date(stamp.createdAt).toISOString() !== stamp.createdAt
  )
    throw Error('运行编号或时间无效。')
  const recomputed = await computeReading(docs, result.protocol)
  if (JSON.stringify(recomputed) !== JSON.stringify(result)) throw Error('复算结果与原记录不一致。')
  const sources = recomputed.documents.map(
    ({ id, revision, digest, title, author, translator, source, language, edition }, i) => ({
      id,
      revision,
      digest,
      body: docs[i].body,
      metadata: { title, author, translator, source, language, ...(edition ? { editionRef: edition } : {}) },
    }),
  )
  const snapshot = {
    format: bundleFormat,
    run: stamp.run,
    createdAt: stamp.createdAt,
    method: methodNotes,
    sources,
    reading: recomputed,
  }
  return { ...snapshot, checksum: await textDigest(JSON.stringify(snapshot)) }
}
export type ReadingBundle = Awaited<ReturnType<typeof readingBundle>>
export async function checkReadingBundle(value: unknown) {
  const bundle = value as ReadingBundle
  if (
    !bundle ||
    bundle.format !== bundleFormat ||
    bundle.reading?.algorithm !== parallelMethod ||
    !Array.isArray(bundle.sources) ||
    typeof bundle.checksum !== 'string'
  )
    throw Error('文件格式或算法版本不受支持。')
  const copy = await readingBundle(bundle, bundle.sources, bundle.reading)
  if (JSON.stringify(copy) !== JSON.stringify(bundle)) throw Error('文件内容、字段顺序或校验值已变化。')
  return copy
}
