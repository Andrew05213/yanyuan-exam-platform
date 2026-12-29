// Standalone offline check: no app build, D1, network, packages or model required.
import { readFileSync, statSync } from 'node:fs'
import { checkReadingBundle } from '../lib/humanities/parallel-bundle.ts'
try {
  const file = process.argv[2]
  if (!file || process.argv.length !== 3) throw Error('请指定一份对读复现包。')
  const stat = statSync(file)
  if (!stat.isFile() || stat.size > 5_000_000) throw Error('请使用 5 MB 以内的普通 JSON 文件。')
  const result = await checkReadingBundle(JSON.parse(readFileSync(file, 'utf8')))
  console.log(
    JSON.stringify({
      ok: true,
      algorithm: result.reading.algorithm,
      checksum: result.checksum,
      groups: result.reading.protocol.groups.length,
      anchors: result.reading.evidence.length,
      counts: result.reading.documents.map((d) => d.metrics.map((m) => m.count)),
    }),
  )
} catch {
  console.error('无法核验对读复现包。请检查文件、方法版本、输入和校验值。')
  process.exitCode = 1
}
