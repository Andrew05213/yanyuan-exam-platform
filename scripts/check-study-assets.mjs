import { readFileSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'

// Keep all entry points on the same content-addressed assets, including the
// shared shell used independently by the literature and humanities pages.
for (const path of ['public/app.js', 'public/study-features.js', 'public/index.html', 'public/admin.html', 'components/workspace-chrome.tsx', 'app/literature/study.tsx','lib/research-session.ts','app/literature/index.html']) {
  const text = readFileSync(path, 'utf8')
  const next = text.replace(/(["']\/?)([\w.-]+\.(?:css|js|json))\?v=[0-9a-f]{12}/g, (_, prefix, file) => {
    const digest = createHash('sha256').update(readFileSync('public/' + file)).digest('hex')
    return prefix + file + '?v=' + digest.slice(0, 12)
  })
  if (text === next) continue
  if (!process.argv.includes('--write')) throw Error('Stale asset references: ' + path)
  writeFileSync(path, next)
}
