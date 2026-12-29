import assert from 'node:assert/strict'
import vm from 'node:vm'
import { readFileSync } from 'node:fs'

const source = name => readFileSync('public/' + name, 'utf8')
const memory = new Map()
const storage = {
  getItem: key => memory.get(key) ?? null,
  setItem: (key, value) => memory.set(key, value),
}
const practice = vm.createContext({structuredClone, Date, console})
const loader = vm.runInContext(source('practice-storage.js') + '\nPracticeStorage', practice)
vm.runInContext(source('study-navigation.js'), practice)
vm.runInContext(source('study-scoring.js'), practice)
vm.runInContext(source('fixed-attempts.js'), practice)
vm.runInContext(source('app.js').replace(/boot\(\);\s*$/, ''), practice)
practice.sample = JSON.parse(source('bank.json'))
const normalize = vm.runInContext('bank=sample;cleanBackup', practice)
const answer = { paperId: 'chinese-a', date: '2026-01-01T00:00:00.000Z', answers: { 1: 'C' }, elapsed: 2 }
const sourceFile = { schema: 1, papers: { 'math-a': { answers: { 1: 'C' } } },
  attempts: Array.from({length: 1007}, (_, i) => ({...answer, date: new Date(i*1000).toISOString()})) }
storage.setItem('user', JSON.stringify(sourceFile))
const old = loader.open(storage, 'user', normalize)
assert.ok(old.value, '旧版记录须由网页使用的计分模块正常恢复')
assert.equal(old.value.attempts.length, 1007)
assert.equal(old.value.attempts[0].score, 4)
assert.equal(old.value.attempts[0].date, '1970-01-01T00:00:00.000Z')
const second = loader.open(storage, 'user', normalize)
old.value.papers['math-a'].answers[2] = 'A'
old.save(old.value)
assert.throws(() => second.save(second.value), /另一个标签页/)
assert.equal(JSON.parse(storage.getItem('user')).papers['math-a'].answers[2], 'A')
assert.equal(loader.open(storage, 'user', normalize).value.attempts.length, 1007)
for (const original of [
  '{broken','null', JSON.stringify({...sourceFile,schema:9}),
  JSON.stringify({...sourceFile,attempts:[{...answer,paperId:'unavailable'}]}),
  JSON.stringify({...sourceFile,attempts:[{...answer,answers:{1:'Z'}}]}),
  JSON.stringify({...sourceFile,papers:{'unknown':{answers:{}}}}),
]) {
  storage.setItem('test', original)
  const item = loader.open(storage, 'test', normalize)
  assert.ok(item.warning)
  assert.equal(item.value,null)
  assert.equal(item.raw,original)
  assert.throws(() => item.save(sourceFile))
  assert.equal(storage.getItem('test'),original)
}
const full = loader.open({...storage,setItem(){throw Error('quota')}}, 'quota', normalize)
assert.throws(() => full.save(sourceFile),/quota/)
console.log('PASS: 1,007 archived submissions, old bank keys, concurrent tabs, storage failure, corrupt or incompatible originals.')

function page() {
  const marker='hezhi-sync-owner-v1'
  memory.clear()
  const calls=[], events={}
  const ui = {addEventListener(key,fn){events[key]=fn}, querySelectorAll(){return []},
    createElement(){return {focus(){},append(){}}},body:{replaceChildren(){ui.hidden=true}}}
  const offline = {reconcile(user){if (user) memory.set(marker,user);else memory.delete(marker)}}
  const api = vm.runInNewContext(source('study-session.js')+'\nStudySession', {
    OfflineWorkspace:offline,localStorage:storage, document:ui, window:ui,
    location:new URL('https://study.test/#today'), AbortController,AbortSignal, URL,Headers,
    fetch:async (path,opts)=>{calls.push({path,opts});return new Response(null,{status:204})}
  })
  return {api,ui,events,calls,marker}
}

const a=page()
await assert.rejects(a.api.request('/api/archive'))
assert.throws(()=>a.api.bind({authenticated:true},null))
assert.throws(()=>a.api.bind({authenticated:'false'},null))
a.api.bind({authenticated:true,userId:'user+A'},null)
await assert.rejects(a.api.request('https://other.test/api/archive'))
await assert.rejects(a.api.request('/static/asset'))
await a.api.request('/api/archive',{headers:{'X-Hezhi-Session':'guest','X-Custom':'ok'}})
assert.equal(a.calls.length,1)
const headers=a.calls[0].opts.headers
assert.equal(headers.get('X-Hezhi-Session'),'user:user%2BA')
assert.equal(headers.get('X-Custom'),'ok')
assert.equal(a.calls[0].opts.cache,'no-store')
storage.setItem(a.marker,'user-B')
a.events.storage({key:a.marker})
assert.equal(a.api.current(),false)
assert.equal(a.ui.hidden,true)
assert.equal(a.calls[0].opts.signal.aborted,true)
await assert.rejects(a.api.request('/api/archive'))
assert.equal(a.calls.length,1)
const b=page()
storage.setItem(b.marker,'B')
assert.throws(()=>b.api.bind({authenticated:true,userId:'A'},null))
assert.equal(storage.getItem(b.marker),'B')
const guest=page()
guest.api.bind({authenticated:false},null)
await guest.api.request('/api/materials')
assert.equal(guest.calls[0].opts.headers.get('X-Hezhi-Session'),'guest')
console.log('PASS: trusted boot, stale responses, guest and authenticated page expectations, local marker invalidation.')
