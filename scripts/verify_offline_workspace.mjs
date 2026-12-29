import assert from 'node:assert/strict';import vm from 'node:vm';import {readFileSync} from 'node:fs';
const code=readFileSync('public/hezhi-sw.js','utf8'),handlers={};let requests=0;
const context={self:{location:{origin:'https://study.test'},addEventListener:(name,fn)=>handlers[name]=fn},URL,Response,fetch:async()=>{requests++;throw Error('offline');}};
vm.runInNewContext(code,context);
const run=(url,method='GET',mode='navigate')=>{let result;handlers.fetch({request:{url,method,mode},respondWith:v=>result=v});return result;};
assert.equal(run('https://study.test/api/session'),undefined);assert.equal(run('https://study.test/api/exam-draft','POST','cors'),undefined);assert.equal(run('https://study.test/signout-with-chatgpt'),undefined);assert.equal(run('https://other.test/index.html'),undefined);assert.equal(run('https://study.test/assets/mark.svg','GET','cors'),undefined);
const response=await run('https://study.test/index.html');assert.equal(response.status,503);assert.match(response.headers.get('cache-control'),/no-store/);assert.match(await response.text(),/未缓存私人资料/);assert.equal(requests,1);
const map=new Map(),store={get length(){return map.size;},key:i=>[...map.keys()][i],getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
const queue=vm.runInNewContext(readFileSync('public/offline-workspace.js','utf8')+'\nOfflineWorkspace',{localStorage:store,sessionStorage:store});
queue.reconcile('A');const op={packet:'p',expectedOwner:'A',revision:0,requestId:'id',draft:{answers:{1:'A'}}};assert.equal(queue.write('p',op),true);assert.equal(queue.read('p').requestId,'id');queue.remove('p','different');assert.ok(queue.read('p'));queue.reconcile('B');assert.equal(queue.read('p'),null);assert.equal(map.has('hezhi-sync-v1:A:p'),false);assert.equal(queue.write('p',op),false);queue.reconcile(null);assert.equal(queue.owner,null);
// An old tab cannot read or enqueue a snapshot after the active owner changes.
queue.reconcile('A');assert.equal(queue.write('p',op),true);
store.setItem(queue.marker,'B');assert.equal(queue.read('p'),null);assert.equal(queue.write('p',op),false);queue.remove('p');assert.ok(store.getItem('hezhi-sync-v1:A:p'));
queue.reconcile('B');assert.equal(store.getItem('hezhi-sync-v1:A:p'),null);
const special='owner@example.invalid';queue.reconcile(special);const encoded=encodeURIComponent(special);for(const key of ['yanyuan-draft-v1:'+encoded+':p','yanyuan-oral-draft-v1:'+encoded+':o','hezhi-worktabs-v1:'+encoded,'hezhi-ai-recovery-v1:'+encoded,'hezhi:note:'+encoded+':n'])store.setItem(key,'private fixture');store.setItem('hezhi-shell-nav-v1','collapsed');queue.reconcile(null);assert.equal([...map.keys()].filter(k=>k.includes(encoded)).length,0);assert.equal(store.getItem('hezhi-shell-nav-v1'),'collapsed');
queue.reconcile('writer');
store.setItem('yanyuan-packet-pending-v1:writer:packet-001','private-paper');
queue.reconcile('next');
assert.equal(store.getItem('yanyuan-packet-pending-v1:writer:packet-001'),null);
console.log('PASS: navigation-only offline fallback, no private cache interception, opt-in queue owner reconciliation.');

queue.reconcile('admissions-test')
store.setItem('hezhi-admission-pending:admissions-test','private')
queue.reconcile('other')
assert.equal(store.getItem('hezhi-admission-pending:admissions-test'),null)

const privateKeys=['hezhi-intake:', 'hezhi-project:', 'hezhi-parallel:', 'hezhi-essay-v1:', 'hz-review-v1:', 'hz-essay-review:', 'yanyuan-oral-draft-v1:', 'hezhi:note:']
queue.reconcile('owner:a')
for (const prefix of privateKeys) for (const scope of ['','hz-tab-draft:']) {
  store.setItem(scope+prefix+'owner%3Aa:entry','private')
  store.setItem(scope+prefix+'owner%3Aab:entry','another user')
}
store.setItem('yanyuan-v2:owner%3Aa','fixed paper history')
queue.reconcile('reader')
for (const prefix of privateKeys) for (const scope of ['','hz-tab-draft:']) {
  assert.equal(store.getItem(scope+prefix+'owner%3Aa:entry'),null)
  assert.equal(store.getItem(scope+prefix+'owner%3Aab:entry'),'another user')
}
assert.equal(store.getItem('yanyuan-v2:owner%3Aa'),'fixed paper history')
console.log('PASS: session changes clear scoped drafts, pending critiques and tab conflict copies, and preserve the fixed collection and other owners.')
