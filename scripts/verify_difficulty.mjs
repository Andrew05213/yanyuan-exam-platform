import fs from 'node:fs';import vm from 'node:vm';import assert from 'node:assert/strict';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
JSON.parse(read('public/bank.json')); // Validate the shared fixture before exercising the difficulty engine.
const hub=JSON.parse(read('public/schools.json')),data=JSON.parse(read('public/difficulty.json')),wf=JSON.parse(read('public/workflows.json'));
const ctx=vm.createContext({Math,Date,JSON,Number,Set,Map,Error,String,Array,Object});for(const p of ['study-scoring','hub-engine','workflows-engine','difficulty-engine'])vm.runInContext(read('public/'+p+'.js'),ctx);const E=ctx.DifficultyEngine;
assert.equal(data.items.length,new Set(data.items.map(x=>x.id)).size);
for(const item of data.items){assert(data.tiers[item.subject].some(t=>t.id===item.tier));assert(item.reason.length>12);assert(item.questions.every(q=>q.sourceId));}
for(const school of hub.schools)for(const subject of school.subjects){const c=E.defaults(subject,school.id,data,wf.profiles);c.excludeAttempted=false;const p=E.makePacket(data,c,hub);assert.equal(p.blocks.flatMap(b=>b.questions).reduce((n,q)=>n+q.points,0),100);assert.equal(p.count,p.blocks.flatMap(b=>b.questions).length);for(const b of p.blocks){assert(b.questions.every(q=>q.difficulty.tier===b.tier));if(b.section==='cloze')for(const q of b.questions)assert(b.text.includes('['+q.id+']'));}}
const c=E.defaults('英语','pku',data,wf.profiles);c.topics=[];c.excludeAttempted=false;c.rows=[{section:'mc',tier:'cet4',count:3},{section:'mc',tier:'tem8',count:3},{section:'reading',tier:'postgrad',count:1},{section:'cloze',tier:'cet6',count:1}];const p=E.makePacket(data,c,hub);assert.equal(p.blocks.filter(b=>b.section==='mc'&&b.tier==='cet4').length,3);assert.equal(p.blocks.filter(b=>b.section==='mc'&&b.tier==='tem8').length,3);assert(p.blocks.filter(b=>b.section==='cloze').every(b=>b.tier==='cet6'));
const changed=structuredClone(c);changed.rows[2].tier='tem8';const poolsA=E.available(data,c,c.rows[3]),poolsB=E.available(data,changed,changed.rows[3]);assert.deepEqual(Array.from(poolsA,x=>x.id),Array.from(poolsB,x=>x.id),'Reading changes must not change cloze tier');
const state={attemptedIds:p.blocks.flatMap(b=>b.questions.map(q=>q.sourceId))};c.excludeAttempted=true;for(const r of c.rows)assert(E.available(data,c,r,state).every(b=>b.questions.every(q=>!state.attemptedIds.includes(q.sourceId))));
for(const [subject,section,tier] of [['英语','mc','tem8plus'],['数学','algebra','competition2'],['语文','modern','graduate']]){const z=E.defaults(subject,'pku',data,wf.profiles);z.rows=[{section,tier,count:1}];const v=E.preview(data,z,{});assert(v.error&&v.stocks[0]===0);assert.throws(()=>E.makePacket(data,z,hub));}
const pair=E.defaults('语文','pku',data,wf.profiles),ch=E.makePacket(data,pair,hub);assert.deepEqual(Array.from(ch.blocks,x=>x.questions.length),[10,10,5]);assert(ch.blocks[0].text.includes('在酒楼上')&&ch.blocks[0].text.includes('鼻子'));assert(ch.blocks[1].text.includes('留侯论')&&ch.blocks[1].text.includes('梓人传'));
const dup=E.defaults('英语','pku',data,wf.profiles);dup.topics=[];dup.fullReadingSets=false;dup.excludeAttempted=false;dup.rows=[{section:'reading',tier:'any',count:2},{section:'reading',tier:'tem8',count:2}];const pp=E.makePacket(data,dup,hub);assert.equal(new Set(pp.blocks.flatMap(b=>b.questions.map(q=>q.sourceId))).size,pp.count);
const q=E.makePacket(data,E.defaults('英语','pku',data,wf.profiles),hub);assert(q.blocks.filter(b=>b.section==='mc').every(b=>b.questions.every(q=>q.points===2)));assert(q.blocks.filter(b=>b.section==='reading').every(b=>b.questions.every(q=>q.points===3)));assert(q.blocks.filter(b=>b.section==='cloze').every(b=>b.questions.every(q=>q.points===1)));
assert.equal(E.migrate(wf.profiles.pku,data,wf.profiles).rows[0].tier,'any');const copy=JSON.parse(JSON.stringify(c));assert.deepEqual(E.migrate(copy,data,wf.profiles),copy);
for(const school of hub.schools.filter(s=>s.subjects.includes('英语')&&!s.outlineOnly)){
 const packet=E.makePacket(data,E.englishPractice(school.id,data,wf.profiles),hub,{},()=>0.5);
 assert.deepEqual(Array.from(packet.blocks,b=>b.section),['reading','cloze','gap-seven','literary','writing','correction','zh-en','en-zh']);
 const seven=packet.blocks.find(b=>b.section==='gap-seven');
 assert.equal(Object.keys(seven.questions[0].paragraphs).length,7);
 assert.equal(seven.questions[0].accepted[0].length,5);
 const answers=Object.fromEntries(packet.blocks.flatMap(b=>b.questions.map(q=>[q.id,q.answer||q.accepted?.[0]||''])));
 const score=ctx.WorkflowEngine.grade(packet,answers);
 assert.equal(score.correct,packet.count-3);
 assert.equal(score.pendingSubjective,3);
}
console.log('PASS: per-section exact tiers, all current school defaults, independent cloze/reading, mixed-tier allocation, no silent fallback, deduplication, intact paired Chinese texts, PKU weights and preset migration.');

const shortage=structuredClone(c);shortage.rows=[{section:'mc',tier:'tem8plus',count:1},{section:'reading',tier:'any',count:1}];const shortagePreview=E.preview(data,shortage);assert.match(shortagePreview.error,/第 1 行/);assert.equal(shortagePreview.stocks[0],0);assert.equal(shortagePreview.stocks[1],null);

// A custom paper at another school may happen to match the PKU section counts.
const sameFormat=E.defaults('英语','pku',data,wf.profiles);
sameFormat.schoolId='speit';
const otherSchool=E.makePacket(data,sameFormat,hub);
assert.equal(otherSchool.count,50);
assert.ok(otherSchool.blocks.every(block=>block.questions.every(question=>question.points===2)));
assert.ok(otherSchool.note.includes('均分'));
