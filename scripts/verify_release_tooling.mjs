// The CLI tests use a synthetic fetch implementation, never an actual origin.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
const python=spawnSync('python3',['-B','scripts/test_release_db.py'],{stdio:'inherit',timeout:60000})
if(python.error)throw python.error
assert.equal(python.status,0)

const conflicting=spawnSync(process.execPath,['--input-type=module','-e',`
  process.env.WACHI_PRODUCTION_URL='https://one.invalid'
  process.argv=['node','production-smoke.mjs','https://two.invalid','--release']
  globalThis.fetch=()=>process.exit(3)
  await import('./scripts/production-smoke.mjs')
`])
assert.equal(conflicting.status,2)
const checks={database:'ok',schema:'ok',scheduler:'ok'}
const release={basic:'ok',review:'matched',research:'matched'}
function smoke(diagnostics, body, status, expected, polls = 1, wait = false) {
  const endpoint='https://local.invalid/api/health'+(diagnostics?'?diagnostics=release':'')
  const code=`
   import assert from 'node:assert/strict'
   delete process.env.WACHI_PRODUCTION_URL
   process.argv=['node','production-smoke.mjs','https://local.invalid',...${JSON.stringify(wait ? ['--release','--wait-for-cron'] : diagnostics ? ['--release'] : [])}]
   const sequence=${JSON.stringify(Array.isArray(body) ? body : [[body,status]])}
   let calls=0
   globalThis.setTimeout=(done,ms)=>{assert.equal(ms,30000);done()}
   globalThis.fetch=async (url,options)=>{
     assert.equal(String(url),${JSON.stringify(endpoint)})
     assert.equal(options.redirect,'error')
     assert.equal(options.cache,'no-store')
     console.log('fixture reached')
     const [data,code]=sequence[Math.min(calls++,sequence.length-1)]
     return Response.json(data,{status:code})
   }
   await import('./scripts/production-smoke.mjs')
  `
  const result=spawnSync(process.execPath,['--input-type=module','-e',code],{encoding:'utf8',timeout:10000})
  assert.equal(result.stdout.match(/fixture reached/g)?.length,polls,result.stderr)
  assert.equal(result.status,expected,result.stderr)
  assert.equal(result.stdout.includes('PASS:'),expected===0)
}
smoke(false,{ok:true,checks},200,0)
smoke(true,{ok:true,checks},200,1)
smoke(true,{ok:true,checks,release},200,0)
smoke(true,{ok:true,checks,release:{...release,review:'different'}},200,1)
smoke(true,{ok:true,checks,release:{...release,research:'unknown'}},200,1)
smoke(true,{ok:false,checks:{...checks,scheduler:'not_seen'},release},503,1)
smoke(true,{ok:true,checks:{...checks,scheduler:'failed'},release},200,1)
smoke(true,{ok:true,checks,release},503,1)
const cold=status=>[{ok:false,checks:{...checks,scheduler:status},release},503]
const live=[{ok:true,checks,release},200]
smoke(true,[cold('not_seen'),cold('running'),live],0,0,3,true)
smoke(true,[cold('not_seen')],0,1,33,true)
for (const state of ['failed','stale','migration_missing']) smoke(true,[cold(state),live],0,1,1,true)
smoke(true,[cold('running'),[{...live[0],release:undefined},200],live],0,1,2,true)
console.log('PASS: offline snapshot preflight and strict release smoke, including old response and failed scheduler.')
