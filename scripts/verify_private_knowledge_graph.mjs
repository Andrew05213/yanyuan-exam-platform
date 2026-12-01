import assert from 'node:assert/strict';
import {graph,pageGraph,mutate,blank,key} from '../lib/knowledge-graph/core.mjs';
const fixture={"resources":[{"id":"r","title":"资料","author":"作者","era":"近现代","theme":"物哀","version":"1"}],"notes":[{"id":"n","title":"笔记","workId":null,"tags":"物哀，审美","revision":1},{"id":"n2","title":"笔记","tags":"物哀","revision":1}],"projects":[{"id":"p","title":"项目","revision":1,"noteIds":["n","other"]}],"weaknesses":[{"subject":"国别","tag":"物哀","uniqueWrong":2,"lastSeen":"2026-11-28"}]};
let state=blank(),g=graph(fixture,state);
assert.equal(g.nodes.filter(n=>n.kind==='note').length,2);
assert.equal(g.edges.filter(e=>e.relation==='project_note').length,1);
assert.equal(g.nodes.filter(n=>n.kind==='weakness').length,1);
assert.equal(g.suggestions.length,3);
const s=g.suggestions[0];
state=mutate(state,g,{action:'suggestion-dismiss',id:s.id},'x','now');g=graph(fixture,state);assert.equal(g.dismissed.length,1);
state=mutate(state,g,{action:'suggestion-restore',id:s.id},'x','now');g=graph(fixture,state);assert.equal(g.dismissed.length,0);
state=mutate(state,g,{action:'suggestion-confirm',id:s.id},'l','now');g=graph(fixture,state);assert.equal(g.edges.filter(e=>e.manual).length,1);assert.equal(g.suggestions.length,2);
state=mutate(state,g,{action:'concept-create',title:'概念',description:'说明'},'c','now');g=graph(fixture,state);assert.equal(pageGraph(g,{q:'概念',kind:'concept'}).total,1);assert.equal(pageGraph(g,{focus:key('note','n')}).focus.node.title,'笔记');
const gone=graph({...fixture,notes:[],resources:[]},state);assert.equal(gone.edges.filter(e=>e.manual).length,0);assert.equal(gone.inactive.length,1);
assert.throws(()=>mutate(state,g,{action:'link-create',from:key('note','n'),to:key('note','n'),relation:'related_to'},'a','now'),/invalid_input/);
assert.throws(()=>mutate(state,g,{action:'link-create',from:key('note','n'),to:'private-other',relation:'related_to'},'a','now'),/not_found/);
assert.throws(()=>mutate(state,g,{action:'link-create',from:key('note','n'),to:key('concept','c'),relation:'cites',note:''},'a','now'),/invalid_input/);
const changed=graph({...fixture,notes:fixture.notes.map(n=>({...n,revision:2}))},state);assert.ok(changed.edges.filter(e=>e.manual).every(e=>e.stale));
assert.throws(()=>pageGraph(g,{focus:'missing'}),/not_found/);assert.throws(()=>pageGraph(g,{offset:-1}),/invalid_input/);
const linkedFixture={
 ...fixture,
 references:[{id:'https://example.test/paper',title:'研究文献',revision:1,authors:['作者'],year:'2025',tags:['物哀'],noteIds:['n'],projectIds:['p']}],
 records:[
  {id:'packet-1',kindLabel:'训练卷',title:'口试训练组合',revision:1,updatedAt:'2026-11-30T00:00:00.000Z',schoolId:'pku',href:'#packet/packet-1'},
  {id:'oral-1',kindLabel:'口试作答',title:'口试复盘',revision:2,updatedAt:'2026-11-30T01:00:00.000Z',schoolId:'pku',href:'#attempt/oral-1',literatureWorkId:'r',packetId:'packet-1'},
  {id:'error-1',kindLabel:'错题档案',title:'错题档案',revision:1,updatedAt:'2026-11-30T02:00:00.000Z',schoolId:'pku',href:'#mistake/error-1'},
  {id:'review-1',kindLabel:'错题复习',title:'错题复习记录',revision:1,updatedAt:'2026-11-30T03:00:00.000Z',schoolId:'pku',href:'#attempt/review-1',parentId:'error-1'}
 ],
 studyTasks:[
  {id:'note-task',day:'2026-11-30',title:'复习读书笔记',kind:'note-review',kindLabel:'笔记复习',status:'done',statusLabel:'已完成',sourceId:'n',minutes:15,evidenceId:'oral-1'},
  {id:'training-task',day:'2026-11-30',title:'完成口试复盘',kind:'target-training',kindLabel:'目标训练',status:'partial',statusLabel:'部分完成',sourceId:'oral-1',minutes:20}
 ],
 examSources:[{id:'exam-1',filename:'原始试卷.pdf',revision:2,updatedAt:'2026-11-30T04:00:00.000Z',approved:true,questionCount:20,source:'校内预测卷'}],
 importLinks:[{recordId:'packet-1',examId:'exam-1'}],
 questionSets:[{id:'qset-1',title:'英语阅读题组',revision:1,updatedAt:'2026-11-30T05:00:00.000Z',subject:'英语',section:'阅读',difficulty:'进阶',reviewStatus:'已审核',questionCount:8}],
 researchRuns:[{id:'research-1',title:'日本文学审美研究',version:'v1',updatedAt:'2026-11-30T06:00:00.000Z',projectId:'p',analysis:true,selection:[{kind:'private',id:'n'},{kind:'reference',id:'https://example.test/paper'}]}]
};
const linked=graph(linkedFixture,blank());
assert.equal(linked.nodes.filter(n=>n.kind==='study_task').length,2);
assert.equal(linked.nodes.filter(n=>n.kind==='training').length,4);
assert.equal(linked.nodes.filter(n=>n.kind==='exam_source').length,1);
assert.equal(linked.nodes.filter(n=>n.kind==='question_set').length,1);
assert.equal(linked.nodes.filter(n=>n.kind==='research_run').length,1);
assert.ok(linked.edges.some(e=>e.relation==='task_source'&&e.from===key('study_task','2026-11-30','note-task')&&e.to===key('note','n')));
assert.ok(linked.edges.some(e=>e.relation==='task_evidence'&&e.to===key('training','oral-1')));
assert.ok(linked.edges.some(e=>e.relation==='training_resource'&&e.from===key('training','oral-1')&&e.to===key('resource','r')));
assert.ok(linked.edges.some(e=>e.relation==='training_packet'&&e.from===key('training','oral-1')&&e.to===key('training','packet-1')));
assert.ok(linked.edges.some(e=>e.relation==='review_parent'&&e.from===key('training','review-1')&&e.to===key('training','error-1')));
assert.ok(linked.edges.some(e=>e.relation==='training_import'&&e.from===key('training','packet-1')&&e.to===key('exam_source','exam-1')));
assert.ok(linked.edges.some(e=>e.relation==='research_project'&&e.from===key('research_run','research-1')&&e.to===key('project','p')));
assert.ok(linked.edges.some(e=>e.relation==='research_note'&&e.to===key('note','n')));
assert.ok(linked.edges.some(e=>e.relation==='research_reference'&&e.to===key('reference','https://example.test/paper')));
assert.equal(pageGraph(linked,{kind:'study_task'}).total,2);

console.log('PASS: private graph typed nodes, explicit evidence, suggestions, owner-visible endpoints, stale versions, validation and paging.');
