// Exercise the real page controllers with delayed/failed requests, without a live account.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { studyViews, renderView, testRenderer } from './render-study-views.mjs'
const StudyFeedback = studyViews('feedback')
const StudyExams = studyViews('exams')
function gradePage(f, kind, options) {
  return renderView(StudyFeedback.GradePanel, f.AIGrading.props(kind, options))
}
function questionPage(f, question, review, section) {
  const props = { question, review, section, authenticated: f.PublicApp.session.authenticated, answers: f.Hub.answers }
  if (question.kind === 'translation') {
    props.gradePanel = StudyFeedback.GradePanel
    props.gradeProps = f.AIGrading.props('translation', { questionId: String(question.id), maxScore: question.points })
  }
  return renderView(StudyExams.MixedQuestion, props)
}
import {attachProgress,progressMarkup,renderProgress} from './verify_ui_progress.mjs';
const root=new URL('../',import.meta.url);
const read=p=>fs.readFileSync(new URL(p,root),'utf8');
const bank=JSON.parse(read('public/bank.json'));
const schools=JSON.parse(read('public/schools.json'));
const difficulty=JSON.parse(read('public/difficulty.json'));
const workflows=JSON.parse(read('public/workflows.json'));
const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject};};
let checks=0;
const check=(value,expected,message)=>{assert.deepEqual(value,expected,message);checks++;};
function startMistakeLibrary(f,selected='base:'+bank.papers[0].id){
 attachProgress(f.ctx)
 vm.runInContext('MistakeLibrary',f.ctx).render(f.MistakeUI,selected)
}
function setup(){
 const nodes=new Map();
 const screen={innerHTML:'',addEventListener(){}};nodes.set('#screen',screen);
 for(const id of ['#essay-save-button','#essay-status','#essay-original','#mistake-source-note','#hub-written-progress'])nodes.set(id,{value:'',textContent:'',disabled:false});
 const document={getElementById:id=>nodes.get('#'+id)||null,querySelector:s=>nodes.get(s)||null,querySelectorAll:()=>[],createElement:()=>({})};
 const ctx=vm.createContext({StudyHome:testRenderer,StudyExams,StudyFeedback,console,crypto,TextEncoder,structuredClone,URL,URLSearchParams,Date,JSON,Number,Math,Set,Map,Object,Array,String,Error,Promise,
  document,bank,location:{hash:'#packet/test',href:'http://localhost:5188/index.html'},history:{replaceState(){}},currentView:'community',currentPaper:null,
  window:{addEventListener(){},scrollTo(){}},confirm:()=>true,setTimeout,clearTimeout,AbortController,
  escapeHTML:s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),
  $:s=>document.querySelector(s),toast(){},navigate(){},pauseAll(){}});
 ctx.StudySession={current:()=>true,request:(...args)=>ctx.fetch(...args)};
 for(const file of ['study-scoring.js','hub-engine.js','workflows-engine.js','difficulty-engine.js','written-attempt.js','packet-delivery.js','draft-slot.js','oral-clock.js','oral-attempt.js','oral-workspace.js','hub.js','ai-grading.js','workflow-app.js','difficulty-ui.js','mistakes.js','mistake-library.js','mistake-review.js','essay-draft.js','essay-photos.js','essay-review.js','writing-workspace.js','writing.js','community.js'])vm.runInContext(read('public/'+file),ctx);
 Object.assign(ctx,{HubEngine:ctx.window.HubEngine,WorkflowEngine:ctx.window.WorkflowEngine,DifficultyEngine:ctx.window.DifficultyEngine});
 const api=vm.runInContext('({Hub,WrittenAttempt,AIGrading,StudyFlow,TierStudio,MistakeUI,WritingUI,PublicApp,DifficultyEngine,WorkflowEngine})',ctx);
 const {Hub,StudyFlow,TierStudio}=api;Hub.data=schools;StudyFlow.data=workflows;TierStudio.data=difficulty;
 Hub.attemptContext=()=>{};Hub.pauseTimer=()=>{};Hub.renderPacket=()=>{};StudyFlow.renderMixed=()=>{api.renders=(api.renders||0)+1;};
 Hub.packet={id:'test',schema:2,kind:'written',schoolId:'pku',title:'Test',minutes:30,count:2,totalPoints:100,createdAt:new Date().toISOString(),blocks:[{questions:[{id:1,kind:'mc',points:50,answer:'A',options:['a','b','c','d']},{id:2,kind:'writing',points:50}]}]};
 Hub.answers={1:'A'};Hub.packetMeta={revision:1};Hub.routeToken=1;StudyFlow.renderedPacketId='test';
 return {...api,nodes,screen,ctx,api};
}

// Guests get a login hint without any model controls or grading config request.
{
 const f=setup();let requests=0;f.ctx.fetch=async()=>{requests++;throw Error('unexpected fetch');};
 for(const kind of ['writing','translation','oral']){
  const html=gradePage(f, kind);check(html.includes('AI 批改需要登录'),true);check(html.includes('data-ai-grade'),false);
 }
 await f.AIGrading.refresh();check(requests,0);
 f.Hub.renderTask(schools.oralItems[0],'pku');
 check(f.screen.innerHTML.includes('访客练习 · 不上传'),true);
 check(f.screen.innerHTML.includes('data-hub="save-attempt"'),false);
}
// Member grading controls remain present; subjective grades are not fabricated.
{
 const f=setup();f.PublicApp.session.authenticated=true;
 for(const kind of ['writing','translation','oral']){const html=gradePage(f, kind);check(html.includes('正在检查 AI 批改配置'),true);check(html.includes('disabled'),true);check(html.includes('data-ai-grade'),true);}
 check(gradePage(f, 'translation',{score:0,maxScore:20}).includes('历史录入分数：0 / 20'),true);
 check(gradePage(f, '" onmouseover="bad').includes('onmouseover'),false);
 const html=questionPage(f, {id:2,kind:'translation',stem:'Translate.',points:25,tag:'Translation'},true);
 check(html.includes('data-flow-manual'),false);check(html.includes('data-ai-grade="translation"'),true);
 f.Hub.renderTask(schools.oralItems[0],'pku');check(f.screen.innerHTML.includes('data-hub-rating'),false);check(f.screen.innerHTML.includes('data-hub-field="reviewer"'),false);check(f.Hub.draft.reviewer,'ai-pending');check(f.Hub.totalScore(f.Hub.draft.ratings),null);
 f.WritingUI.draft=f.WritingUI.blank();f.WritingUI.renderEditor();check(f.screen.innerHTML.includes('data-ai-grade="writing"'),true);check(f.screen.innerHTML.includes('essay-review-import'),true);
}
{
 const {Hub,StudyFlow}=setup();let saves=0;Hub.store=async()=>{saves++;throw Error('must not save');};
 await StudyFlow.submitMixed();check(saves,0);check(StudyFlow.mixedResult.objectiveScore,50);check(StudyFlow.mixedResult.total,null);check(Hub.review,true);check(Hub.busy,false);
}
// Declining incomplete submission must not reveal answers or store an attempt.
{
 const f=setup();f.ctx.confirm=()=>false;let saves=0;f.Hub.store=async()=>{saves++;};
 await f.StudyFlow.submitMixed();check(saves,0);check(!!f.Hub.review,false);check(f.StudyFlow.mixedResult,null);check(!!f.Hub.busy,false);
}
// A failed cloud save still leaves the grade visible and allows another submission.
{
 const {Hub,StudyFlow,PublicApp}=setup();PublicApp.session.authenticated=true;Hub.store=async()=>{throw Error('offline');};
 await StudyFlow.submitMixed();check(StudyFlow.mixedResult.objectiveScore,50);check(StudyFlow.mixedSaveError.includes('offline'),true);check(Hub.busy,false);
 Hub.store=async()=>({id:'attempt',revision:1});await StudyFlow.submitMixed();check(Hub.writtenMeta.revision,1);check(StudyFlow.mixedSaveError,'');
}
// Saving must not replace the next page or mark later edits as already saved.
{
 const f=setup(),d=deferred();f.PublicApp.session.authenticated=true;f.Hub.store=()=>d.promise;
 const task=f.StudyFlow.submitMixed(),renders=f.api.renders;f.Hub.routeToken++;f.screen.innerHTML='next page';d.resolve({revision:1});await task;
 check(f.api.renders,renders);check(f.screen.innerHTML,'next page');
}
{
 const f=setup(),d=deferred();f.PublicApp.session.authenticated=true;f.Hub.store=()=>d.promise;
 const task=f.StudyFlow.submitMixed();f.StudyFlow.answerInput({value:'B',dataset:{flowAnswer:'1'},hasAttribute:n=>n==='data-flow-answer'});d.resolve({revision:1});await task;
 check(f.Hub.writtenMeta,null);check(f.StudyFlow.mixedResult,null);
}
// Editing an essay answer invalidates its old manual score, even during save.
{
 const f=setup();f.Hub.answers[2]='Original.';f.StudyFlow.manualScores[2]='40';
 f.StudyFlow.answerInput({value:'Revised.',dataset:{flowAnswer:'2'},hasAttribute:n=>n==='data-flow-answer'});
 check(Object.hasOwn(f.StudyFlow.manualScores,2),false);check(f.WorkflowEngine.grade(f.Hub.packet,f.Hub.answers,f.StudyFlow.manualScores).total,null);
 const result={remove(){this.removed=true;}};f.nodes.set('.flow-mixed-result',result);
 f.StudyFlow.answerInput({value:'30',dataset:{flowManual:'2'},hasAttribute:n=>n==='data-flow-manual'});check(result.removed,true);
}
// Slow cloud-source selection cannot override a newer selection (including failure).
for(const fail of [false,true]){
 const f=setup(),d=deferred();f.Hub.api=()=>d.promise;f.Hub.validatePacket=()=>{};f.MistakeUI.fromLegacy=p=>({title:p.title,id:p.id,count:p.count});
 const slow=f.MistakeUI.selectSource('cloud:slow');await f.MistakeUI.selectSource('base:'+bank.papers[1].id);
 if(fail)d.reject(Error('old failure'));else d.resolve({payload:{kind:'written',title:'old'}});await slow;
 check(f.MistakeUI.packet.id,bank.papers[1].id);check(f.MistakeUI.sourceKey,'base:'+bank.papers[1].id);
}
// The background source list cannot reset the user's latest selection.
{
 const f=setup(),d=deferred(),select={value:'base:'+bank.papers[0].id,options:[],append(o){this.options.push(o);}};
 f.PublicApp.session.authenticated=true;f.PublicApp.session.userId='A';f.nodes.set('#mistake-source',select);f.Hub.api=()=>d.promise;f.MistakeUI.fromLegacy=p=>({id:p.id,title:p.title,count:p.count});
 startMistakeLibrary(f,'cloud:previous');
 const loading=f.MistakeUI.loadSources('cloud:previous');await Promise.resolve();select.value='base:'+bank.papers[1].id;await f.MistakeUI.selectSource(select.value);
 d.resolve({records:[{id:'previous',title:'Previous',subtype:'written'}]});await loading;
 check(select.value,'base:'+bank.papers[1].id);check(f.MistakeUI.packet.id,bank.papers[1].id);
 check(f.screen.progress.props.selected,select.value);
}
// Late community data or errors must not overwrite another view.
for(const fail of [false,true]){
 const f=setup(),d=deferred();f.StudyFlow.request=()=>d.promise;let errors=0;f.Hub.errorPage=()=>{errors++;};
 const loading=f.PublicApp.detail('material');f.Hub.routeToken++;f.screen.innerHTML='studio';
 if(fail)d.reject(Error('old error'));else d.resolve({material:{}});await loading;
 check(f.screen.innerHTML,'studio');check(errors,0);
}
// Text typed while an essay save is in flight stays in the editor, unsaved.
{
 const f=setup(),d=deferred();f.PublicApp.session={authenticated:true,userId:'A'};f.Hub.id=()=> 'essay-test';f.WritingUI.draft={originalText:'Original.',images:[],schoolId:'pku',title:'Essay'};
 f.WritingUI.readDraft=()=>{};f.WritingUI.renderEditor=()=>{throw Error('must preserve editor');};f.Hub.store=()=>d.promise;
 f.Hub.api=async()=>({id:'essay-test',kind:'essay',revision:1,schoolId:'pku',title:'Essay',sourceHash:'hash',payload:{originalText:'Original.'}});
 const saving=f.WritingUI.save();f.WritingUI.draft.originalText='New edits.';d.resolve({id:'essay-test',revision:1});await saving;
 check(f.WritingUI.draft.originalText,'New edits.');check(f.WritingUI.dirty,true);check(f.WritingUI.record.revision,1);check(f.Hub.busy,false);
}
// An old essay-load failure must not replace a new page.
{
 const f=setup(),d=deferred();f.Hub.api=()=>d.promise;let errors=0;f.Hub.errorPage=()=>{errors++;};
 const loading=f.WritingUI.load('old');f.Hub.routeToken++;f.screen.innerHTML='new page';d.reject(Error('old error'));await loading;check(errors,0);
}
// JSON backups retain actual answers, manual scores and time; malformed data is rejected.
{
 const f=setup();let started=false;f.ctx.fetch=async()=>({ok:true,arrayBuffer:async()=>new ArrayBuffer(0)});f.ctx.Tesseract={createWorker(){started=true;}};
 await assert.rejects(f.WritingUI.createOCRWorker('eng'),/下载不完整/);check(started,false);
 f.ctx.fetch=async()=>({ok:true,arrayBuffer:async()=>new ArrayBuffer(2048)});let language,options;
 f.ctx.Tesseract.createWorker=async(l,_,o)=>{language=l;options=o;return {terminate(){}};};await f.WritingUI.createOCRWorker('eng+chi_sim');
 check(language,'eng+chi_sim');check(options.gzip,false);check(options.langPath.endsWith('/ocr/data'),true);
}
{
 const f=setup();f.Hub.answers[2]='My essay.';f.StudyFlow.manualScores[2]='40';f.Hub.writtenTimer={elapsed:15,running:false};
 const backup=JSON.parse(JSON.stringify(f.Hub.packetBackup())),practice=f.Hub.backupPractice(backup.packet,backup.practice);
 check(practice.answers[2],'My essay.');check(practice.manualScores[2],'40');check(practice.elapsedSeconds,15);check(f.Hub.backupPractice(backup.packet,undefined),null);
 check(Object.keys(f.Hub.backupPractice(backup.packet,{manualScores:{2:''}}).manualScores).length,0);
 assert.throws(()=>f.Hub.backupPractice(backup.packet,{answers:{1:'Z'}}));assert.throws(()=>f.Hub.backupPractice(backup.packet,{manualScores:{2:51}}));checks+=2;
 f.Hub.validatePacket=()=>{};f.Hub.createPacket=async p=>{f.Hub.packet={...p,id:'imported'};};
 const event={target:{files:[{size:100,text:async()=>JSON.stringify(backup)}],value:'file'}};await f.Hub.importPacket(event);
 check(f.Hub.answers[2],'My essay.');check(f.Hub.writtenTimer.id,'imported');check(f.StudyFlow.manualScores[2],'40');check(event.target.value,'');
}
// Exercise the actual templates for all schools/subjects after the text cleanup.
{
 const f=setup(),config=f.DifficultyEngine.defaults('英语','pku',difficulty,workflows.profiles);
 config.excludeAttempted=false;config.excludeGenerated=false;config.excludeMaterials=false;
 const packet=f.DifficultyEngine.makePacket(difficulty,config,schools,{});packet.id='complete';
 f.Hub.packet=packet;f.Hub.answers={1:'B'};f.Hub.validatePacket=p=>f.WorkflowEngine.validatePacket(p);
 const backup=JSON.stringify(f.Hub.packetBackup());
 await f.Hub.importPacket({target:{files:[{size:backup.length,text:async()=>backup}],value:'backup'}});
 check(f.Hub.answers[1],'B');check(f.Hub.packet.id!=='complete',true);check(f.Hub.packetMeta.revision,0);check(f.Hub.saveError,'');
}
{
 const f=setup();
 for(const file of ['school-directory.js','school-workspace.js','studio-workspace.js'])vm.runInContext(read('public/'+file),f.ctx);
 f.ctx.ExamStandards={data:JSON.parse(read('public/exam-standards.json'))};
 f.Hub.renderSchools();check((f.screen.innerHTML.match(/class="hub-school-card"/g)||[]).length,10);
 check(f.screen.innerHTML.includes('ONE SPACE'),false);check(f.screen.innerHTML.includes('资料与招生参考'),true);
 f.TierStudio.updateStocks=()=>{};f.TierStudio.loadPresets=()=>{};
 const attachments=[];
 f.ctx.AIStudio={attach:()=>attachments.push('questions')};
 f.PublicApp.guestStudio=()=>attachments.push('guest');
 f.ctx.SchoolTracks={language:id=>f.Hub.schoolById(id).defaultLanguageId,selector:()=>'<label>目标语种</label>'};
 for(const school of schools.schools)for(const subject of school.subjects){f.Hub.school=school.id;f.TierStudio.reset(subject,school.id);f.TierStudio.render();check(attachments.splice(0),['questions','guest']);check(f.screen.innerHTML.includes('data-standard="'+(f.ctx.ExamStandards.data.schools[school.id]?'reported':school.examStandardStatus==='pending'?'pending':'general')+'"'),true);check(f.screen.innerHTML.includes('id="build-outline"'),true);check(f.screen.innerHTML.includes('id="tier-form"'),true);check(f.screen.innerHTML.includes('data-tier-field="count"'),true);check((f.screen.innerHTML.match(/<details\b/g)||[]).length,(f.screen.innerHTML.match(/<\/details>/g)||[]).length);}
}

{
 const f=setup(),q={id:1,kind:'multiple',points:50,stem:'判断各项',tag:'集合',options:['甲','乙','丙','丁'],answer:'AC',analysis:'逐项验证',sourceId:'ai-fixture'};
 f.Hub.packet.subject='数学';f.Hub.packet.blocks[0].questions[0]=q;
 const html=questionPage(f, q,false,'math-multiple');
 check((html.match(/type="checkbox"/g)||[]).length,4);check(html.includes('不计部分分'),true);
 const el={value:'C',dataset:{flowMulti:'1'},hasAttribute:n=>n==='data-flow-multi',closest:()=>({querySelector:()=>null,querySelectorAll:()=>[{value:'C'},{value:'A'}]})};
 f.StudyFlow.answerInput(el);check(f.Hub.answers[1],'AC');check(f.WorkflowEngine.grade(f.Hub.packet,f.Hub.answers).objectiveScore,50);
 const subjectHTML=questionPage(f, {id:2,kind:'writing',points:50,stem:'证明',reference:'完整解答',analysis:'采分点'},true,'math-solution');
 check(subjectHTML.includes('data-flow-manual'),true);check(subjectHTML.includes('data-ai-grade'),false);
 const p={entries:[{qid:1,question:q,correct:'AC',selected:'AD'}]};
 check((renderProgress("RedoQuestions",{entries:p.entries,answers:f.MistakeUI.redoAnswers,onAnswer(){}}).match(/type="checkbox"/g)||[]).length,4);
 const checkbox={type:'checkbox',dataset:{redoAnswer:'1'},hasAttribute:n=>n==='data-redo-answer',closest:()=>({querySelectorAll:()=>[{value:'C'},{value:'A'}]})};
 f.MistakeUI.change({target:checkbox});check(f.MistakeUI.redoAnswers[1],'AC');
 checkbox.closest=()=>({querySelectorAll:()=>[]});f.MistakeUI.change({target:checkbox});check(Object.hasOwn(f.MistakeUI.redoAnswers,1),false);
}

// OCR line coordinates render as an escaped, selectable overlay on the actual page.
{
 const f=setup(),w=f.WritingUI;w.draft={images:[{id:'asset-test',filename:'page.jpg',ocrText:'line',ocrLines:[{text:'<line>',bbox:{x0:10,y0:20,x1:60,y1:40}}]}]};
 const html=renderView(StudyFeedback.EssayImages,w.imageProps());check(html.includes('data-flow="essay-crop-select"'),true);check(html.includes('&lt;line&gt;'),true);
 const img={naturalWidth:100,naturalHeight:100,scrollIntoView(){}},mark={style:{},hidden:true};f.nodes.set('#essay-page-image',img);f.nodes.set('.essay-ocr-highlight',mark);w.highlightLine(0);check(mark.hidden,false);check(mark.style.left,'10%');check(mark.style.height,'20%');
}
// Suggestions are only offered from an already-saved, unmodified review.
{
 const f=setup();f.ctx.ReportPractice={suggestion:null};let destination='';f.ctx.navigate=x=>{destination=x;};f.WritingUI.draft={latestReview:{priorities:['Revise grammar']}};f.WritingUI.record={id:'essay'};f.WritingUI.dirty=false;
 await f.WritingUI.click('essay-plan',{});check(destination,'today');check(f.ctx.ReportPractice.suggestion.title,'作文复习 · Revise grammar');f.WritingUI.dirty=true;destination='';await f.WritingUI.click('essay-plan',{});check(destination,'');
}
// Subjective review displays only escaped data and drops a response for a changed account.
{
 const f=setup();Object.assign(f.PublicApp.session,{authenticated:true,userId:'A'});f.Hub.routeToken=2;startMistakeLibrary(f);
 f.ctx.fetch=async()=>({ok:true,json:async()=>({items:[{id:'essay-1',kind:'essay',title:'<title>',focus:'<advice>'}],truncated:false})});
 await f.MistakeUI.loadSubjective();const view=progressMarkup(f.screen);check(view.includes('&lt;advice&gt;'),true);check(view.includes('<advice>'),false);check(view.includes('#essay/essay-1'),true);
 const pending=deferred();f.ctx.fetch=()=>pending.promise;const task=f.MistakeUI.loadSubjective();f.PublicApp.session.userId='B';pending.resolve({ok:true,json:async()=>({items:[{id:'private',kind:'essay',title:'PRIVATE',focus:'PRIVATE'}]})});await task;check(progressMarkup(f.screen).includes('PRIVATE'),false);
}
// Archive only answered incorrect choice questions from a saved attempt, idempotently.
{
 const f=setup();f.PublicApp.session.authenticated=true;f.PublicApp.session.userId='A';const packet={id:'packet-test',schema:2,kind:'written',schoolId:'pku',title:'Exam',subject:'英语',count:5,blocks:[{title:'Part',text:'source',questions:[{id:1,kind:'mc',answer:'A',options:['a','b','c','d'],points:25,tag:'x'},{id:2,kind:'mc',answer:'B',options:['a','b','c','d'],points:25,tag:'x'},{id:3,kind:'mc',answer:'C',options:['a','b','c','d'],points:25,tag:'x'},{id:4,kind:'writing',points:25},{id:5,kind:'fill',accepted:['right'],points:25,tag:'grammar',stem:'Fill the blank',analysis:'Use right'}]}]};
 const record={id:'attempt-1',kind:'written-attempt',schoolId:'pku',payload:{packet,answers:{1:'B',2:'B',4:'draft',5:'wrong'}}};let saved=null,calls=0;
 f.Hub.api=async()=>{if(saved)return saved;throw Error('档案不存在');};f.Hub.store=async(kind,school,title,payload,meta)=>{calls++;saved={id:meta.id,payload,kind,schoolId:school};return saved;};
 await f.MistakeUI.fromAttempt(record);check(calls,1);check(saved.payload.entries.length,2);check(saved.payload.entries[1].qid,5);check(saved.payload.entries[1].correct,'right');check(saved.payload.entries[0].qid,1);check(saved.payload.entries[0].selected,'B');check(saved.payload.sourceAttemptId,'attempt-1');check(saved.payload.entries[0].context.text,'source');check(renderProgress('RedoQuestions',{entries:saved.payload.entries,answers:f.MistakeUI.redoAnswers,onAnswer(){}}).includes('data-redo-answer="5"'),true);check(f.MistakeUI.markdown(saved.payload).includes('wrong'),true);
 await f.MistakeUI.fromAttempt(record);check(calls,1);check(f.Hub.busy,false);
}
// A reflection follows its original version, never overwrites a different remote note, and
// remains exportable while an earlier round awaits a receipt. No old page can replay after logout.
{
 const f=setup()
 const storage=new Map(),disk={getItem:key=>storage.get(key)??null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)}
 Object.assign(f.ctx,{localStorage:disk,sessionStorage:disk})
 const review=vm.runInContext('MistakeReview',f.ctx),ui=f.MistakeUI
 const parent={id:'error-set-practice',kind:'error-set',revision:1,schoolId:'pku',title:'Group',payload:{packet:{subject:'英语',title:'Practice'},entries:[{qid:1,correct:'A',question:{id:1,kind:'mc',answer:'A'}}],reflection:''}}
 Object.assign(f.PublicApp.session,{userId:'A',authenticated:true})
 const note={value:'My notes'},status={textContent:''}
 f.nodes.set('#mistake-reflection',note)
 f.nodes.set('#mistake-reflection-status',status)
 const key='hz-review-v1:A:'+parent.id
 check(review.attach(ui,parent,true),true)
 review.note(note.value)
 check(JSON.parse(storage.get(key)).revision,1)
 const latest={...parent,revision:2,payload:{...parent.payload,reflection:'Elsewhere'}}
 check(review.attach(ui,latest,true),true)
 let sent=[]
 f.Hub.store=async(...args)=>{sent.push(args);return {id:args[4].id,revision:args[4].revision+1}}
 await review.reflect()
 check(sent.length,0)
 check(review.reflection(),'My notes')
 review.reconcile()
 await review.reflect()
 check(sent.length,1)
 check(sent[0][4].revision,2)
 check(ui.record.revision,3)
 check(ui.record.payload.reflection,note.value)
 check(storage.has(key),false)
 ui.redoAnswers[1]='B'
 const save=deferred()
 f.Hub.store=async(...args)=>{sent.push(args);return save.promise}
 const request=review.submit()
 check(JSON.parse(storage.get(key)).pending.payload.answers[1],'B')
 ui.redoAnswers[1]='A'
 review.checkpoint()
 save.resolve({id:sent[1][4].id,revision:1})
 await request
 check(ui.redoAnswers[1],'A')
 check(JSON.parse(storage.get(key)).pending,null)
 check(JSON.parse(storage.get(key)).answers[1],'A')
 storage.set(key,'{"version":9}')
 review.attach(ui,ui.record,true)
 review.note('blocked')
 check(storage.get(key),'{"version":9}')
 f.PublicApp.session.userId='B'
 check(review.reflection(),'')
 await review.reflect()
 await review.submit()
 check(sent.length,2)
}
// Identical hand-entered errors belong to separate accounts and editions; prior IDs keep working.
{
 const f=setup()
 const ui=f.MistakeUI,rows=new Map()
 Object.assign(f.PublicApp.session,{authenticated:true,userId:'A'})
 const packet=ui.fromLegacy(bank.papers[0])
 const q=packet.blocks[0].questions[0]
 const wrong=q.answer==='B'?'A':'B'
 const parsed=f.WorkflowEngine.parseErrors(q.id+wrong,packet)
 const fingerprint=packet.id+'|'+JSON.stringify(parsed.entries.map(e=>[e.sourceId,e.selected]))
 const payload={schema:1,fingerprint,packet,...parsed}
 const oldId='error-'+ui.fingerprint(fingerprint)
 let writes=0,drop=true
 f.Hub.api=async path=>{
    const id=path.slice(4)
    const r=rows.get(id)
    if(!r||r.ownerId!==f.PublicApp.session.userId)throw Object.assign(Error('档案不存在'),{status:404})
    return r
 }
 f.Hub.store=async(kind,schoolId,title,payload,meta)=>{
    check(rows.has(meta.id),false)
    const row={kind,schoolId,title,payload,id:meta.id,ownerId:f.PublicApp.session.userId,revision:1}
    rows.set(row.id,row)
    writes++
    if(drop){drop=false;throw Object.assign(Error('unknown'),{status:504})}
    return row
 }
 const save=(p=payload)=>ui.persistGroup(p,'Review',ui.context())
 const a=await save()
 check(a.reused,true)
 check((await save()).record.id,a.record.id)
 f.PublicApp.session.userId='B'
 const b=await save()
 check(a.record.id===b.record.id,false)
 check(writes,2)
 const changed=structuredClone(payload)
 changed.packet.sourceVersion='another-edition'
 const c=await save(changed)
 check(b.record.id===c.record.id,false)
 check(writes,3)
 f.PublicApp.session.userId='C'
 rows.set(oldId,{...a.record,id:oldId,ownerId:'C'})
 check((await save()).record.id,oldId)
 check(writes,3)
 const stale=ui.context()
 f.PublicApp.session.userId='D'
 check(await ui.persistGroup(payload,'Review',stale),undefined)
 check(writes,3)
}
// Keep the 501st record even on duplicate pages, and ignore late or cross-account results.
{
 const f=setup(),ui=f.MistakeUI
 Object.assign(f.PublicApp.session,{authenticated:true,userId:'A'})
 const query={value:''}
 f.nodes.set('#mistake-query',query)
 startMistakeLibrary(f)
 const content=()=>progressMarkup(f.screen)
 const row=n=>({id:'id-'+n,title:'<item-'+n+'>',schoolId:'pku',createdAt:'2026-09-03T12:34:56Z'})
 let calls=[]
 const next={time:'2026-09-03T12:34:56.000Z',id:'id-499'}
 f.Hub.api=async url=>{
    calls.push(url)
    return calls.length===1?{records:Array.from({length:500},(_,n)=>row(n)),next}:{records:[row(499),row(500)]}
 }
 await ui.search()
 check(content().includes('<item-0>'),false)
 check(content().includes('&lt;item-0&gt;'),true)
 check((content().match(/review-row/g)||[]).length,12)
 for(let n=0;n<42;n++)await f.screen.progress.props.onMore()
 check(calls.length,2)
 check(calls[1].includes('beforeId=id-499'),true)
 check((content().match(/review-row/g)||[]).length,501)
 check(content().includes('#mistake/id-500/redo'),true)
 check(f.screen.progress.props.more,false)
 check(/id="mistake-more"[^>]*hidden/.test(content()),true)
 const slow=deferred()
 f.Hub.api=()=>slow.promise
 const old=ui.search()
 query.value='new & now'
 f.Hub.api=async url=>{check(url.includes('&q=new%20%26%20now'),true);return {records:[row(601)]}}
 await ui.search()
 slow.resolve({records:[row(602)]})
 await old
 check(content().includes('id-601'),true)
 check(content().includes('id-602'),false)
 const stalled=deferred()
 f.Hub.api=()=>stalled.promise
 const pending=ui.search()
 f.PublicApp.session.userId='B'
 stalled.resolve({records:[row(603)]})
 await pending
 check(content().includes('id-603'),false)
}
// The archive stays within the current route and the latest search, and a
// returned cursor is used only after all buffered rows have been revealed.
{
 const f=setup(),fields={school:{value:'all'},kind:{value:'all'},query:{value:''}}
 attachProgress(f.ctx)
 const content=()=>progressMarkup(f.screen)
 for(const [key,value] of Object.entries(fields))f.nodes.set('#flow-archive-'+key,value)
 Object.assign(f.PublicApp.session,{userId:'A',authenticated:true})
 Object.assign(f.ctx,{URLSearchParams})
 vm.runInContext(read('public/study-archive.js'),f.ctx)
 const archive=vm.runInContext('StudyArchive',f.ctx)
 const row=n=>({kind:'essay',title:'<row-'+n+'>',id:'r-'+n,revision:1,schoolId:'pku'})
 const next={id:'record',time:'2026-01-01T12:00:00.000Z'}
 let count=0
 f.Hub.api=async url=>{
   count++
   if(count===1)return {records:Array.from({length:500},(_,i)=>row(i)),next}
   check(url.includes('beforeId=record'),true)
   return {records:[row(499),row(500)]}
 }
 await archive.open()
 check(content().includes('#essay/r-23'),true)
 check(content().includes('#essay/r-24'),false)
 check(content().includes('<row-'),false)
 for(let n=0;n<21;n++)await archive.load()
 check(count,2)
 check((content().match(/<article /g)||[]).length,501)
 check(f.screen.progress.props.more,false)
 check(/id="flow-archive-more"[^>]*hidden/.test(content()),true)
 const older=deferred()
 f.Hub.api=()=>older.promise
 const old=archive.load(true)
 fields.query.value='100% &'
 f.Hub.api=async url=>{
    check(new URLSearchParams(url).get('q'),'100% &')
    check(new URLSearchParams(url).get('literal'),'1')
    return {records:[row(900)]}
 }
 await archive.load(true)
 older.resolve({records:[row(800)]})
 await old
 check(content().includes('r-900'),true)
 check(content().includes('r-800'),false)
 const stale=deferred()
 f.Hub.api=()=>stale.promise
 const switching=archive.load(true)
 f.PublicApp.session.userId='B'
 stale.resolve({records:[row(902)]})
 await switching
 check(content().includes('r-902'),false)
}
// A mistake link opens the planner review queue without accepting arbitrary route data.
{
 const f=setup();vm.runInContext(read('public/study-planner.js'),f.ctx);const planner=vm.runInContext('StudyPlanner',f.ctx);planner.load=()=>{};
 f.ctx.location.href='https://site.test/?reviewError=error-123#today';planner.mount({});check(planner.tab,'review');check(planner.reviewSource,'error-123');
 f.ctx.location.href='https://site.test/?reviewError=%3Cscript%3E#today';planner.mount({});check(planner.tab,'tasks');check(planner.reviewSource,'');
}
// A literature task opens in its explicitly linked language and retains its work context.
{
 const f=setup();f.Hub.languageFor=()=> 'en';f.ctx.location.href='https://site.test/?readingPractice=ja&readingWork=genji&readingTask=jp-mono#task/pku/jp-mono';f.ctx.location.hash='#task/pku/jp-mono';f.Hub.page=()=>{};let task=null;f.Hub.renderTask=(...v)=>{task=v;};
 check(f.Hub.route('task/pku/jp-mono'),true);check(task[0].id,'jp-mono');check(task[4].workId,'genji');check(task[4].languageId,'ja');
 f.Hub.languageFor=()=> 'de';f.ctx.location.href='https://site.test/?readingPractice=ja&readingWork=genji&readingTask=jp-borrow#task/pku/jp-mono';task=null;check(f.Hub.route('task/pku/jp-mono'),false);check(task,null);
}
{
 const f=setup(),item=schools.oralItems.find(x=>x.id==='jp-mono');f.Hub.languageFor=()=> 'en';f.Hub.renderTask(item,'pku',null,null,{workId:'genji',languageId:'ja'});check(f.Hub.draft.literatureWorkId,'genji');check(f.screen.innerHTML.includes('/literature?work=genji#reader'),true);check(f.screen.innerHTML.includes('/reading-notes'),true);
}
// Work association is saved with the oral attempt and its recording.
{
 const f=setup(),item=schools.oralItems.find(x=>x.id==='jp-mono');f.PublicApp.session.authenticated=true;f.PublicApp.session.userId='A';f.Hub.languageFor=()=> 'ja';
 for(const id of ['#hub-save-attempt','#hub-save-status','#hub-draft-state'])f.nodes.set(id,{textContent:'',className:'',disabled:false});
 f.Hub.renderTask(item,'pku',null,null,{workId:'genji',languageId:'ja'});f.Hub.draft.answer='A saved response';let payload=null;f.Hub.store=async(_kind,_school,_title,p)=>{payload=p;return {id:'attempt-saved',revision:1};};await f.Hub.saveAttempt();check(payload.literatureWorkId,'genji');check(payload.targetLanguageId,'ja');
}
// Two tab-local workspaces share a device draft. A late network response must
// never clear a newer snapshot. No implicit submission occurs on restore.
function attemptStorage() {
 const values=new Map()
 return {getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,String(v)),removeItem:k=>values.delete(k)}
}
function attemptPage(device,tab=attemptStorage()){
 const f=setup()
 Object.assign(f.ctx,{localStorage:device,sessionStorage:tab})
 f.PublicApp.session={userId:'synthetic',authenticated:true}
 f.Hub.packet.createdAt='2026-01-03T02:59:00.000Z'
 f.Hub.answers={}
 f.WrittenAttempt.restore(f.Hub.packet)
 return f
}
{
 const device=attemptStorage(),a=attemptPage(device)
 const key=a.StudyFlow.draftKey('test')
 const clock=new Date('2026-01-03T23:59:45.000Z').valueOf()
 a.Hub.writtenTimer={id:'test',running:true,lastStart:clock,elapsed:18}
 check(a.WrittenAttempt.elapsed(a.Hub.packet,clock+25000),43)
 check(a.WrittenAttempt.elapsed(a.Hub.packet,clock-9000),18)
 check(a.WrittenAttempt.elapsed(a.Hub.packet,clock+3600000),1800)
 a.Hub.writtenTimer.running=false
 a.Hub.answers={1:'A',2:'draft'}
 const request=[]
 a.Hub.store=async(...args)=>{request.push(JSON.stringify(args));throw Error('gateway')}
 await a.StudyFlow.submitMixed()
 const failed=JSON.parse(device.getItem(key))
 check(failed.pending.meta.id,failed.attemptId)
 check(failed.elapsedSeconds,18)
 const b=attemptPage(device)
 check(b.StudyFlow.mixedResult.objectiveScore,50)
 check(!!b.Hub.writtenMeta,false)
 check(b.Hub.writtenTimer.running,false)
 check(request.length,1)
 b.Hub.store=async(...args)=>{request.push(JSON.stringify(args));return {id:args.at(-1).id,revision:1}}
 await b.StudyFlow.submitMixed()
 await b.StudyFlow.submitMixed()
 check(request.length,2)
 check(request[0],request[1])
 check(device.getItem(key),null)
 b.StudyFlow.answerInput({value:'30',dataset:{flowManual:'2'},hasAttribute:n=>n==='data-flow-manual'})
 const marking=attemptPage(device)
 check(marking.Hub.writtenMeta.id,failed.attemptId)
 check(marking.StudyFlow.writtenDirty,true)
 marking.Hub.store=b.Hub.store
 await marking.StudyFlow.submitMixed()
 const graded=JSON.parse(request[2])
 check(graded.at(-1).revision,1)
 check(graded.at(-1).id,failed.attemptId)
 check(graded[3].completedAt,failed.pending.payload.completedAt)
 check(graded[3].submission.requestId!==failed.pending.payload.submission.requestId,true)
 b.StudyFlow.answerInput({value:'B',dataset:{flowAnswer:'1'},hasAttribute:n=>n==='data-flow-answer'})
 check(b.Hub.writtenMeta,null)
 check(b.WrittenAttempt.current().id!==failed.attemptId,true)
}
{
 const device=attemptStorage(),session=attemptStorage(),a=attemptPage(device,session)
 const key=a.StudyFlow.draftKey('test')
 a.Hub.answers={1:'A'}
 check(a.StudyFlow.saveDraft(),true)
 const b=attemptPage(device)
 b.Hub.answers={1:'B'}
 check(b.StudyFlow.saveDraft(),true)
 const newest=device.getItem(key)
 a.Hub.answers={1:'C'}
 check(a.StudyFlow.saveDraft(),false)
 check(device.getItem(key),newest)
 check(attemptPage(device,session).Hub.answers[1],'C')
 check(attemptPage(device).Hub.answers[1],'B')
 a.StudyFlow.clearDraft('test')
 check(device.getItem(key),newest)
 device.setItem(key,'{"format":8,"answers":{"1":"A"}}')
 const old=device.getItem(key)
 const c=attemptPage(device)
 c.Hub.answers={1:'D'}
 check(c.StudyFlow.saveDraft(),false)
 check(device.getItem(key),old)
 c.StudyFlow.clearDraft('test')
 check(device.getItem(key),old)
 device.setItem(key,JSON.stringify({answers:{1:'A'},elapsedSeconds:92}))
 const legacy=attemptPage(device)
 check(legacy.Hub.answers[1],'A')
 check(legacy.Hub.writtenTimer.elapsed,92)
}
console.log('PASS: '+checks+' frontend grading, save failure, delayed request, essay edit, backup and template checks.');
