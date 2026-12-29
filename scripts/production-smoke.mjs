// Optional manual probe. Never schedules the Worker, migrates data or deploys.
const args = process.argv.slice(2)
const diagnostic = args.includes('--release')
const wait = args.includes('--wait-for-cron')
const origins = args.filter(arg => !arg.startsWith('--'))
const configured = process.env.WACHI_PRODUCTION_URL || origins[0]
if (!configured || origins.length > 1 || (wait && !diagnostic) ||
    args.some(a => a.startsWith('--') && !['--release', '--wait-for-cron'].includes(a))) {
  console.error('Usage: node scripts/production-smoke.mjs [HTTPS_ORIGIN] [--release [--wait-for-cron]]')
  process.exit(2)
}
let endpoint
try {
  const base = new URL(configured)
  if (origins.length && new URL(origins[0]).origin !== base.origin)
    throw Error('Conflicting deployment targets')
  const local = base.protocol === 'http:' && ['localhost','127.0.0.1'].includes(base.hostname)
  if ((!local && base.protocol !== 'https:') || base.username || base.password)
    throw Error('Expected HTTPS without embedded credentials')
  endpoint = new URL('/api/health',base)
  if (diagnostic) endpoint.searchParams.set('diagnostics','release')
} catch {
  console.error('Invalid or conflicting origin. Set WACHI_PRODUCTION_URL or pass one matching HTTPS origin.')
  process.exit(2)
}

async function verify() {
  // A first scheduled tick may be pending. Opt in to one bounded 15-minute
  // interval plus one minute for completion, with no retries on other faults.
  const deadline = performance.now() + 16 * 60_000
  for (let attempt = 0; ; attempt++) {
    const remaining = Math.floor(deadline - performance.now())
    if (remaining <= 0) throw Error('Timed out waiting for a successful scheduled run.')
    const response = await fetch(endpoint, {
      redirect: 'error', headers: {Accept:'application/json'}, cache:'no-store',
      signal: AbortSignal.timeout(Math.min(12_000, remaining)),
    })
    const payload = await response.json()
    const {checks,scheduler,release} = payload
    console.log(JSON.stringify({endpoint:endpoint.origin,httpStatus:response.status,checks,scheduler,
      ...(diagnostic ? {release:release ?? null} : {})},null,2))
    if (diagnostic && (release?.basic !== 'ok' || release?.review !== 'matched' || release?.research !== 'matched'))
      throw Error('Release structure differs or is unavailable. Check the build and offline ledger.')
    if (checks?.database !== 'ok' || checks.schema !== 'ok')
      throw Error('Database or basic schema unavailable.')
    if (response.status === 200 && payload.ok === true && checks.scheduler === 'ok') return
    const transient = response.status === 503 && payload.ok === false &&
      ['not_seen','running'].includes(checks.scheduler)
    if (!wait || !transient || attempt >= 32)
      throw Error('Production acceptance failed. Check the Worker Cron trigger and deployment logs.')
    if (performance.now() + 30_000 >= deadline)
      throw Error('Timed out waiting for a successful scheduled run.')
    await new Promise(resolve => setTimeout(resolve,30_000))
  }
}
try {
  await verify()
  if (diagnostic) console.log('Structural checks matched. Ledger, backfills and release approval remain separate.')
  console.log('PASS: production database, required schema and recent scheduled Worker execution are healthy.')
} catch (error) {
  console.error('Production health request failed: ' + error.message)
  process.exit(1)
}
