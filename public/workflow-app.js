'use strict';
const StudyFlow={
 data:null,manualScores:{},aiGrades:{},writtenDirty:false,mixedResult:null,mixedSaveError:'',renderedPacketId:null,
 e:s=>Hub.e(s),
 async request(url,body,options={}){
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),30000);
  try{const r=await StudySession.request(url,{...options,method:options.method||(body?'POST':'GET'),headers:options.headers||(body?{'Content-Type':'application/json'}:undefined),body:body?JSON.stringify(body):undefined,credentials:'same-origin',signal:controller.signal});if(!r.headers.get('content-type')?.includes('application/json'))throw Error('连接需要重新登录；请保留当前原稿或先导出。');const data=await r.json();if(!r.ok)throw Object.assign(Error(data.error||'操作尚未完成'),{status:r.status});return data;}catch(e){if(e.name==='AbortError')throw Error('响应超时，请保留当前内容后重试。');throw e;}finally{clearTimeout(timer);}
 },
 init(data){
  this.data=data;
  $('#screen').addEventListener('click',e=>this.click(e));
  $('#screen').addEventListener('change',e=>this.change(e));
  $('#screen').addEventListener('input',e=>this.input(e));
  window.addEventListener('beforeunload',event=>{if(this.hasUnsavedWritten()){event.preventDefault();event.returnValue='';}});
  MistakeUI.init();
 },
 hasUnsavedWritten(){return !!(document.querySelector('.flow-mixed-paper')&&Hub.packet?.kind==='written'&&Object.values(Hub.answers||{}).some(a=>String(a).trim())&&(!Hub.writtenMeta||this.writtenDirty||this.mixedSaveError));},
 renderGuestCorrections(){
  const p=Hub.packet,reviewed=p?.kind==='written'&&p.id===this.renderedPacketId&&this.mixedResult;
  const missed=reviewed?this.mixedResult.details.filter(q=>['待订正','未答'].includes(q.status)):[];
  StudyHome.show($('#screen'), StudyProgress.GuestCorrections, {
    packet: reviewed ? { id: p.id, title: p.title } : null,
    missed: missed.length, signin: PublicApp.signin(),
  })
 },
 renderMixed(){
  const p=Hub.packet;if(this.renderedPacketId!==p.id){this.manualScores={};this.aiGrades={};this.writtenDirty=false;this.mixedResult=null;this.mixedSaveError='';this.renderedPacketId=p.id;}
  this.restoreDraft(p);
  const gradeById = {}
  for (const block of p.blocks) for (const q of block.questions) {
    if (!['writing','translation'].includes(q.kind) ||
        (q.kind === 'writing' && /^(cn-|math-)/.test(block.kind))) continue
    const grade = this.aiGrades[q.id]
    gradeById[q.id] = AIGrading.props(q.kind, {
      score: this.manualScores[q.id] ?? null, maxScore: q.points, questionId: String(q.id),
      assessment: grade?.answer === (Hub.answers[q.id] || '') ? grade : null,
    })
  }
  Hub.mountPacket({
    gradePanel: StudyFeedback.GradePanel, gradeById,
    result: this.mixedResult, dirty: this.writtenDirty,
    manualScores: this.manualScores, pending: !!WrittenAttempt.current().pending,
    wordCount: WorkflowEngine.countWords,
  })
  Hub.restoreWrittenTimer();
  if(typeof ExamWorkspace!=='undefined')ExamWorkspace.attach();
  if(typeof ExamTouch!=='undefined')ExamTouch.attach();
  ExamEditor.attach();
  QualityUI.decorate();
 },
 retryQuestion(button) {
  const packet = Hub.packet, token = Hub.routeToken, owner = PublicApp.session.userId
  const block = packet.blocks.find((b) => b.questions.some((q) => String(q.id) === button.dataset.questionId))
  const question = block?.questions.find((q) => String(q.id) === button.dataset.questionId)
  if (!question || !Hub.review) return
  const following = this.mixedResult?.details.find((item) =>
    Number(item.id) > Number(question.id) && ['待订正', '未答'].includes(item.status))
  const dialog = document.createElement('dialog')
  dialog.setAttribute('aria-label', '重做第 ' + question.id + ' 题')
  dialog.className = 'exam-retry-dialog'
  button.after(dialog)
  const active = () => Hub.packet === packet && token === Hub.routeToken &&
    owner === PublicApp.session.userId && StudySession.current() && button.isConnected
  dialog.onclose = () => {
    StudyHome.clear(dialog)
    dialog.remove()
    if (!active()) return
    if (dialog.returnValue === 'next' && following) ExamWorkspace.openCorrection(following.id)
    else button.focus()
  }
  StudyHome.show(dialog, StudyExams.RetryQuestion, {
    question, text: block.text,
    evaluate: (answer) => {
      if (!active()) return false
      const score = WorkflowEngine.grade({ subject: packet.subject, blocks: [{ questions: [question] }], count: 1 },
        { [question.id]: answer })
      if (Hub.writtenMeta?.id) this.rememberCorrection(Hub.writtenMeta.id, packet.title, question.id, score.correct > 0)
      return score.correct > 0
    },
    back: () => dialog.close(),
    next: following ? () => dialog.close('next') : undefined,
  })
  dialog.showModal()
 },
 clearResult() {
  const result = $('.flow-mixed-result')
  if (!result) return
  const host = result.closest?.('[data-exam-result]')
  if (host) StudyHome.clear(host)
  else result.remove()
 },
 corrections(){
  const user=PublicApp.session?.userId;
  if(!user||!PublicApp.session.authenticated)return [];
  try{
   const rows=JSON.parse(localStorage.getItem(this.draftKey('corrections:recent'))||'[]');
   return Array.isArray(rows)?rows.filter(r=>r&&/^[A-Za-z0-9_-]{1,100}$/.test(r.attempt)&&Number.isSafeInteger(r.question)&&typeof r.title==='string').slice(0,20):[];
  }catch{return [];}
 },
 rememberCorrection(attempt,title,question,correct){
  const rows=this.corrections().filter(row=>row.attempt!==attempt||row.question!==Number(question));
  try{localStorage.setItem(this.draftKey('corrections:recent'),JSON.stringify([{attempt,title,question:Number(question),correct},...rows].slice(0,20)));}catch{}
 },
 async submitMixed(){
  if(Hub.busy)return;if(!Object.values(Hub.answers).some(a=>String(a).trim())){toast('请先填写至少一题。');return;}
  const packet=Hub.packet,routeToken=Hub.routeToken;const answered=Object.values(Hub.answers).filter(a=>String(a).trim()).length;if(!Hub.review&&answered<packet.count&&!confirm('还有 '+(packet.count-answered)+' 题未作答，确认交卷并查看答案？'))return;Hub.pauseTimer();Hub.busy=true;
  let payload;
  const unchanged=()=>Hub.packet===packet&&JSON.stringify(Hub.answers)===JSON.stringify(payload.answers)&&JSON.stringify(this.manualScores)===JSON.stringify(payload.manualScores);
  const visible=()=>Hub.packet===packet&&Hub.routeToken===routeToken;
  try{
   const score=WorkflowEngine.grade(packet,Hub.answers,this.manualScores,this.aiGrades);
   payload={schema:2,packet:WorkflowEngine.clone(packet),answers:{...Hub.answers},manualScores:{...this.manualScores},aiGrades:{...this.aiGrades},...score,referenceSeen:!!Hub.writtenReferenceSeen,elapsedSeconds:WrittenAttempt.elapsed(),completedAt:new Date().toISOString()};
   this.mixedResult=score;this.mixedSaveError='';Hub.review=true;
   if(visible())this.renderMixed();
   if(!PublicApp.session.authenticated){toast('核分完成，可导出作答；登录后可保存到学习档案。');return;}
   const meta=await WrittenAttempt.submit(payload);
   if(meta&&visible())toast('本次作答已保存。');
  }catch(e){if(payload&&unchanged())this.mixedSaveError='核分完成，保存失败：'+e.message;toast(e.message);}
  finally{Hub.busy=false;if(visible()){this.renderMixed();if(Hub.writtenMeta)Hub.attemptContext(Hub.writtenMeta.id);}}
 },
 restoreAttempt(record){
  if(record.kind==='written-attempt'&&record.payload.packet?.schema===2){const p=record.payload;WorkflowEngine.validatePacket(p.packet);Hub.packet=p.packet;Hub.packetMeta={id:p.packet.id,revision:1};Hub.writtenMeta=record;Hub.answers=p.answers||{};Hub.review=true;Hub.writtenReferenceSeen=!!p.referenceSeen;this.mixedSaveError='';Hub.writtenTimer={id:p.packet.id,remaining:Math.max(0,p.packet.minutes*60-(p.elapsedSeconds||0)),elapsed:p.elapsedSeconds||0,running:false};this.renderedPacketId=p.packet.id;this.manualScores=p.manualScores||{};this.aiGrades=p.aiGrades||{};this.writtenDirty=false;this.mixedResult=WorkflowEngine.grade(p.packet,Hub.answers,this.manualScores,this.aiGrades);Hub.saveError='';this.renderMixed();return true;}return false;
 },
 packetMarkdown(p){let out=`# ${p.title}\n\n${p.schoolName}\n\n${p.note}\n\n`;for(const b of p.blocks){out+=`## ${b.title}\n\n`;if(b.source)out+=`出处：${b.source}${b.sourceUrl?' '+b.sourceUrl:''}\n\n`;if(b.text)out+=`${b.text}\n\n`;for(const q of b.questions){out+=`${q.id}. ${q.stem} (${q.points}分)\n\n`;if(typeof q.sourceId==='string'&&q.sourceId.startsWith('private-import:')&&typeof q.source==='string')out+=`出处：${q.source}\n\n`;if(q.options)out+=q.options.map((o,i)=>'ABCD'[i]+'. '+o).join('\n\n')+'\n\n';if(q.paragraphs)out+=Object.entries(q.paragraphs).map(([a,t])=>a+'. '+t).join('\n\n')+'\n\n';if(q.text)out+=q.text+'\n\n';}}out+='\n# 参考与评分\n\n';for(const b of p.blocks)for(const q of b.questions)out+=`${q.id}. ${q.answer||q.accepted?.join(' / ')||'主观题待批改或自评'}\n\n${q.analysis||''}\n\n${q.reference||q.guide?.join('\n')||''}\n\n${Array.isArray(q.evidence)?q.evidence.map(e=>e.title+' · '+e.version+' · 第'+e.paragraph+'段：'+e.quote).join('\n')+'\n\n':''}`;return out;},
 async renderArchive(kind,school){return StudyArchive.open(kind,school)},
 kindNames(){return {packet:'训练卷',preset:'个人预设','error-set':'错题档案',essay:'作文与翻译','oral-attempt':'口试复盘','written-attempt':'笔试作答','review-attempt':'错题复习','legacy-backup':'旧版备份'};},
 recordLink(r){return '#'+({packet:'packet/',preset:'preset/','error-set':'mistake/',essay:'essay/'}[r.kind]||'attempt/')+r.id;},
 async copy(text){try{if(navigator.clipboard?.writeText)await navigator.clipboard.writeText(text);else{const area=document.createElement('textarea');area.value=text;document.body.append(area);area.select();if(!document.execCommand('copy'))throw Error('copy');area.remove();}toast('已复制。');return true;}catch{toast('当前浏览器未能自动复制，请选中页面中的文本复制。');return false;}},
 async click(event){
  const b=event.target.closest('[data-flow]');if(!b)return;const action=b.dataset.flow;
  if(action==='archive-attempt-errors'){if(Hub.busy||!Hub.writtenMeta?.id||this.writtenDirty)return;try{const token=Hub.routeToken,owner=PublicApp.session.userId,record=await Hub.api('?id='+encodeURIComponent(Hub.writtenMeta.id));if(Hub.routeToken===token&&PublicApp.session.userId===owner)await MistakeUI.fromAttempt(record);}catch(e){toast('无法读取已保存作答：'+e.message);}return;}
  if(action==='retry-question'){this.retryQuestion(b);return;}
  if(action==='archive-more'){await this.loadArchive(false);return;}
  if(action==='submit-mixed')await this.submitMixed();if(action==='mixed-reference'&&(this.mixedResult||Hub.writtenMeta)){Hub.review=!Hub.review;if(Hub.review)Hub.writtenReferenceSeen=true;this.renderMixed();}
  if(action==='packet-errors')MistakeUI.fromPacket(Hub.packet);
  if(action==='to-essay'){
    const packet=Hub.packet,token=Hub.routeToken
    const q=packet.blocks.flatMap(block=>block.questions).find(q=>q.id===Number(b.dataset.questionId))
    if(!q||!PublicApp.session.authenticated)return
    try{
      await StudyResources.ready(['writingView'])
      if(Hub.packet===packet&&Hub.routeToken===token&&StudySession.current())WritingUI.fromQuestion(packet,q,Hub.answers[q.id]||'')
    }catch(e){if(token===Hub.routeToken)toast(e.message)}
    return
  }
  await MistakeUI.click(action,b);if(typeof WritingUI!=='undefined')await WritingUI.click(action,b);
 },
 change(event){const el=event.target;if(el.id==='flow-archive-school'||el.id==='flow-archive-kind')this.loadArchive(true);this.answerInput(el);MistakeUI.change(event);if(typeof WritingUI!=='undefined')WritingUI.change(event);},
 input(event){const el=event.target;this.answerInput(el);MistakeUI.input(event);if(typeof WritingUI!=='undefined')WritingUI.input(event);},
 answerInput(el) {
  const multi = el.hasAttribute('data-flow-multi')
  const manual = el.hasAttribute('data-flow-manual')
  if (!multi && !manual && !el.hasAttribute('data-flow-answer')) return
  const id = el.dataset.flowAnswer || el.dataset.flowMulti || el.dataset.flowManual
  const value = multi
    ? Array.from(el.closest('.options').querySelectorAll('input:checked'), (box) => box.value).sort().join('')
    : el.value
  if (!manual && Hub.answers[id] === value) return
  const question = Hub.packet.blocks.flatMap((block) => block.questions).find((q) => String(q.id) === id)
  if (manual) {
    if (WrittenAttempt.current().pending) {
      el.value = this.manualScores[id] ?? ''
      toast('请先重试并确认上一次保存。')
      return
    }
    if (!question) return
    if (value !== '' && (!Number.isFinite(Number(value)) || Number(value) < 0 || Number(value) > question.points)) {
      el.value = this.manualScores[id] ?? ''
      toast('自评得分须在本题分值范围内。')
      return
    }
    if (value === '') delete this.manualScores[id]
    else this.manualScores[id] = value
    WrittenAttempt.markChanged()
  } else {
    WrittenAttempt.edited()
    delete this.aiGrades[id]
    if (['writing', 'translation'].includes(question?.kind)) delete this.manualScores[id]
    Hub.answers[id] = value
    const count = document.querySelector(`[data-flow-wordcount="${id}"]`)
    if (count) count.textContent = WorkflowEngine.countWords(value) + ' words'
    const progress = $('#hub-written-progress')
    const answered = Object.values(Hub.answers).filter((answer) => String(answer).trim()).length
    if (progress) progress.textContent = '已答 ' + answered + '/' + Hub.packet.count
    const score = document.querySelector(`[data-flow-manual="${id}"]`)
    if (score && !Object.hasOwn(this.manualScores, id)) score.value = ''
  }
  if (typeof AIGrading !== 'undefined') AIGrading.buttons()
  this.mixedResult = null
  this.mixedSaveError = ''
  this.clearResult()
  this.saveDraft()
  if (!manual && typeof ExamWorkspace !== 'undefined') ExamWorkspace.updateCard()
 },

draftKey(id){return 'yanyuan-draft-v1:'+encodeURIComponent(PublicApp.session.userId||'')+':'+id;},
latestDraft(latestPacket){
 if(!PublicApp.session.authenticated||!PublicApp.session.userId)return null;
 const prefix=this.draftKey('');
 const seen=new Set();
 let latest=null;
 const read=(storage,suffix)=>{
  for(let i=0;i<storage.length;i++){
   const key=storage.key(i)
   if(!key?.startsWith(prefix)||!key.endsWith(suffix))continue
   const id=key.slice(prefix.length,key.length-suffix.length)
   if(!/^[A-Za-z0-9_-]{1,100}$/.test(id)||seen.has(id))continue
   // Match WrittenAttempt.restore: a fork in this tab supersedes the shared copy.
   seen.add(id)
   let raw
   try{raw=JSON.parse(storage.getItem(key)||'null')}catch{continue}
   const summary=StudyAgenda.summarizeLocal(id,raw,latestPacket,Hub.packet?.id)
   if(summary)latest=StudyAgenda.preferred(latest,{...summary,conflict:!!suffix})
  }
 }
 try{read(sessionStorage,':conflict')}catch{}
 try{read(localStorage,'')}catch{}
 return latest
},
saveDraft(){return WrittenAttempt.persist();},
restoreDraft(packet){WrittenAttempt.restore(packet);},
clearDraft(id){if(Hub.packet?.id===id)WrittenAttempt.clear(Hub.packet);},
async loadArchive(reset=false){return StudyArchive.load(reset)},
};
