import { readFileSync as read, writeFileSync, mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { createHash } from 'node:crypto'
import { strict as assert } from 'node:assert'
const req = createRequire(import.meta.url)
const { build } = req(createRequire(req.resolve('wrangler')).resolve('esbuild'))
const bank = JSON.parse(read('public/bank.json'))
const blocks = bank.papers
  .find((p) => p.id === 'chinese-a-literary')
  .sections[0].blocks.map(({ title, source, sourceUrl, note, text, questions }) => ({
    title,
    source,
    sourceUrl,
    note,
    text,
    questions: questions.map(({ id, stem, options, answer, analysis, points, tag }) => ({
      id,
      stem,
      options,
      answer,
      analysis,
      points,
      tag,
    })),
  }))
assert.deepEqual(
  blocks.map((b) => b.questions.map((q) => q.id)),
  [
    [1, 2, 3, 4, 5],
    [6, 7, 8, 9, 10],
  ],
)
for (const q of blocks.flatMap((b) => b.questions)) {
  assert.equal(q.options.length, 4)
  assert.match(q.answer, /^[ABCD]$/)
  assert.equal(q.points, 4)
}
const signature = createHash('sha256').update(JSON.stringify(blocks)).digest('hex').slice(0, 16)
const uri = (file, mime = 'image/webp') =>
  'data:' + mime + ';base64,' + read('public/assets/' + file).toString('base64')
const assets = {
  art: uri('hokusai-ejiri.webp'),
  stream: uri('hokusai-bridge.webp'),
  logo: uri('mark.svg', 'image/svg+xml'),
}
const result = await build({
  entryPoints: ['candidate-v4/app/main.tsx'],
  bundle: true,
  charset: 'utf8',
  minify: true,
  jsx: 'automatic',
  platform: 'browser',
  target: 'es2021',
  write: false,
  legalComments: 'inline',
  define: {
    'process.env.NODE_ENV': '"production"',
    __BLOCKS__: JSON.stringify(blocks),
    __ART__: JSON.stringify(assets),
    __SIG__: JSON.stringify(signature),
  },
})
const css = read('candidate-v4/app/styles.css', 'utf8')
const script = result.outputFiles[0].text.replace(/<\/script/gi, '<\\/script')
const html =
  '<!doctype html><html lang="zh-Hans"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data:; style-src \'unsafe-inline\'; script-src \'unsafe-inline\'; connect-src \'none\'; base-uri \'none\'; form-action \'none\'"><title>和知 AI · 双空间设计原型</title><style>' +
  css +
  '</style><body><div id="root"></div><script>' +
  script +
  '</script></body></html>'
const dir = 'outputs/v4-preview/dist'
mkdirSync(dir, { recursive: true })
mkdirSync('outputs/v4-preview/.openai', { recursive: true })
writeFileSync('outputs/v4-preview/.openai/hosting.json', JSON.stringify({ static: { directory: 'dist' } }))
writeFileSync(dir + '/index.html', html)
console.log('Offline preview ·', html.length, 'characters · sample', signature)
