import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createContext,runInContext} from 'node:vm';

// Exercise the same submit and polling functions as the browser. Transport,
// clock and DOM are deterministic; no model calls or real user data.
const scripts=['ai-questions.js','ai-generation-recovery.js'].map(name=>
  readFileSync(new URL('../public/'+name,import.meta.url),'utf8'));
const form={subject:'英语',topic:'城市雨水',difficulty:'进阶',type:'reading',count:'3',words:'',focus:'',minutes:'40'};
const reply=(title='saved')=>({items:[{id:title,questions:[{id:'q'}]}],model:'fixture',elapsedMs:42,progress:{stage:'complete',calls:[]}});
const gateway=()=>Object.assign(Error('Gateway timeout'),{status:504});
const settle=async()=>{for(let n=0;n<10;n++)await Promise.resolve();};
function deferred(){
  let resolve,reject;
  const promise=new Promise((ok,fail)=>{resolve=ok;reject=fail;});
  return {resolve,reject,promise};
}
function harness({storage=new Map(),post=()=>Promise.resolve(reply()),read=()=>Promise.resolve(reply()),owner='A'}={}){
  const updates=[],requests=[],timers=new Map();
  let now=50_000,counter=0,requestCounter=0;
  const current={session:{authenticated:true,userId:owner}},fields={...form};
  const recovery={hidden:true,textContent:'',querySelector(){return this;}};
  const button={disabled:false,textContent:''};
  const ctx=createContext({
    window:{},TierStudio:{init(){},render(){}},PublicApp:current,
    document:{getElementById:id=>({'ai-form':fields,'ai-recovery':recovery,'ai-generate':button})[id]??null},
    FormData:class{constructor(f){this.f=f;}get(k){return this.f[k];}},
    localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},
    crypto:{randomUUID:()=> 'new-task-fixture-'+(++requestCounter)}, URLSearchParams,
    Date:class extends Date{static now(){return now;}},
    setTimeout:(f,delay)=>{const id=++counter;timers.set(id,{f,at:now+delay});return id;},
    clearTimeout:id=>timers.delete(id),
  });
  for(const script of scripts)runInContext(script,ctx);
  const studio=ctx.window.AIStudio;
  studio.state.status={ready:true};
  for(const k of ['captureForm','restoreForm','renderPreview','applyStatus'])studio[k]=()=>{};
  studio.setStatus=message=>updates.push({message});
  studio.showError=(message,retry=false)=>updates.push({error:message,retry});
  studio.request=(url,options)=>{
    const method=options.method||'GET';
    requests.push({method,url,options});
    if(method==='POST')return post(options.body);
    const params=new URL(url,'https://fixture.invalid').searchParams;
    assert.equal(params.get('result'),'1','poll must fetch owner-scoped result if available');
    assert.equal(options.body,undefined);
    return read(params.get('requestId'));
  };
  return {studio,current,fields,timers,updates,requests,storage,
    get posts(){return requests.filter(x=>x.method==='POST');},
    get gets(){return requests.filter(x=>x.method==='GET');},
    recover:()=>runInContext('AIGenerationRecovery.recover(window.AIStudio)',ctx),
    saved:()=>runInContext('AIGenerationRecovery.read()',ctx),
    jump:ms=>{now+=ms;},
    async tick(){
      const entry=Array.from(timers).sort((a,b)=>a[1].at-b[1].at)[0];
      assert.ok(entry,'expected scheduled status read');
      const [key,{f,at}]=entry;
      timers.delete(key);now=Math.max(now,at);await f();
    }};
}

{
  const h=harness();
  await h.studio.generate();
  assert.match(h.studio.state.notice,/已生成 1 题/);
  assert.equal(h.posts.length,1); assert.equal(h.gets.length,0);
  assert.equal(h.posts[0].options.timeout,225_000);
  assert.equal(h.saved().pending,false); assert.equal(h.timers.size,0);
}
{
  let reads=0;
  const h=harness({post:async()=>{throw gateway();},read:async()=>{
    if(++reads===1)throw Error('网络断开');
    return reads===2?{progress:{stage:'auditing',recordedCalls:1}}:reply();
  }});
  await h.studio.generate();
  assert.match(h.studio.state.notice,/核对原出题任务/);
  await h.tick(); await h.tick(); assert.match(h.studio.state.notice,/独立审题/);
  await h.tick();
  assert.match(h.studio.state.notice,/已取回 1 题/);
  assert.equal(h.posts.length,1); assert.equal(h.gets.length,3);
  assert.equal(h.saved().pending,false); assert.equal(h.timers.size,0);
}
{
  const inflight=deferred();
  const h=harness({post:()=>inflight.promise});
  const submitting=h.studio.generate();
  await h.tick();
  assert.equal(h.studio.state.items[0].id,'saved');
  assert.equal(h.studio.state.busy,false);
  inflight.reject(gateway()); await submitting;
  assert.equal(h.studio.state.items[0].id,'saved');
  assert.equal(h.posts.length,1); assert.equal(h.gets.length,1); assert.equal(h.timers.size,0);
}
{
  const inflight=deferred();
  let n=0;
  const h=harness({post:()=>inflight.promise,read:async()=>++n===1?{progress:{stage:'interrupted'}}:reply()});
  const submitting=h.studio.generate();
  h.jump(195_000); await h.tick();
  assert.equal(h.studio.state.busy,true,'a near-deadline POST may still save results');
  await h.tick(); inflight.resolve(reply('late-post')); await submitting;
  assert.equal(h.studio.state.items[0].id,'saved');
}
{
  const h=harness({post:async()=>{throw gateway();},read:async()=>({progress:{stage:'failed',error:'独立审题未完成：模型处理超时。',recordedCalls:2}})});
  await h.studio.generate(); await h.tick();
  assert.equal(h.posts.length,1); assert.equal(h.studio.state.items.length,0);
  assert.ok(h.updates.some(x=>x.error?.includes('模型处理超时')));
  assert.equal(h.saved().pending,false); assert.equal(h.timers.size,0);
}
{
  const old=harness({post:async()=>{throw gateway();}});
  await old.studio.generate();
  const original=old.posts[0].options.body.requestId;
  const now=harness({storage:old.storage,read:async id=>{assert.equal(id,original);return reply();}});
  await now.studio.generate(); await now.tick();
  assert.equal(now.posts.length,0);
  assert.match(now.studio.state.notice,/已取回/);
}
{
  const h=harness({post:async()=>{throw gateway();},read:async()=>({progress:{stage:'waiting'}})});
  await h.studio.generate();
  const id=h.studio.state.requestId;
  h.jump(236_000); await h.tick();
  assert.equal(h.studio.state.busy,false); assert.equal(h.studio.state.requestId,id);
  assert.match(h.updates.findLast(x=>x.error).error,/读取上次任务/);
  assert.equal(h.timers.size,0); assert.equal(h.saved().pending,true);
  await h.studio.generate(); await h.tick();
  assert.equal(h.posts.length,1);
}
{
  const h=harness({post:async()=>{throw gateway();},read:async()=>({progress:{stage:'interrupted'}})});
  await h.studio.generate();await h.tick();
  assert.equal(h.posts.length,1);assert.equal(h.saved().pending,true);
  assert.equal(h.studio.state.busy,false);assert.equal(h.timers.size,0);
  await h.recover();
  assert.equal(h.posts.length,1);
}
{
  const inflight=deferred();
  const h=harness({post:()=>inflight.promise});
  const submission=h.studio.generate();
  h.current.session.userId='B';
  inflight.resolve(reply());await submission;await h.tick();await settle();
  assert.equal(h.studio.state.items.length,0);assert.equal(h.gets.length,0);
  assert.equal(h.saved(),null);
}
console.log('9 AI generation recovery scenarios passed (no real model calls).');
