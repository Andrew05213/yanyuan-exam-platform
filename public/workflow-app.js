'use strict';
const StudyFlow={
 data:null,manualScores:{},aiGrades:{},writtenDirty:false,mixedResult:null,mixedSaveError:'',renderedPacketId:null,archiveRecords:[],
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
  $('#screen').innerHTML=`<div class="page-heading"><h1>错题复习</h1><p>游客可回看并重做当前训练卷的错题；跨试卷错题本和历史记录仍需登录。</p></div>
  <section class="hub-panel"><h2>本次练习</h2>${reviewed?`<p>${this.e(p.title)} · ${missed.length?missed.length+' 道客观题答错或未答。':'客观题没有待订正。'}</p><a class="btn primary" href="#packet/${this.e(p.id)}">返回试卷与解析</a>`:'<p>用公共题库完成一份笔试训练并核分后，这里会显示本次订正情况。</p><a class="btn primary" href="#studio">去笔试组卷</a>'} ${PublicApp.loginLink('登录使用历史错题本')}</section>`;
 },
 renderMixed(){
  const p=Hub.packet;if(this.renderedPacketId!==p.id){this.manualScores={};this.aiGrades={};this.writtenDirty=false;this.mixedResult=null;this.mixedSaveError='';this.renderedPacketId=p.id;}
  this.restoreDraft(p);
  const result=this.mixedResult,review=Hub.review;
  $('#screen').innerHTML=`<a class="back-link" href="#school/${this.e(p.schoolId)}">← 返回学校专区</a><header class="exam-header"><div><h1>${this.e(p.title)}</h1><div class="meta">${this.e(p.schoolName)} · ${p.count} 小题 · 满分100 · ${p.minutes}分钟 · ${Hub.dateText(p.createdAt)}</div></div><span class="hub-cloud-state ${Hub.packetMeta?.revision?'saved':'unsaved'}">${Hub.packetMeta?.revision?'✓ 训练卷已保存云端':'训练卷尚未保存'}</span></header>${Hub.saveError?`<div class="notice">${this.e(Hub.saveError)} <button class="text-link" data-hub="retry-packet-save">重试保存训练卷</button></div>`:''}${Hub.packetTools()}${this.mixedSaveError?`<div class="notice" role="status">${this.e(this.mixedSaveError)} <button class="text-link" data-flow="submit-mixed">重试保存作答</button></div>`:''}<details class="help-note"><summary>试卷说明</summary><p>${this.e(p.note)}</p></details><div class="flow-section-summary">${p.blocks.map(b=>`<span>${this.e(b.title)} · ${b.questions.length}题 / ${b.questions.reduce((n,q)=>n+q.points,0)}分</span>`).join('')}</div><div class="hub-written-toolbar no-print"><div><b id="hub-written-clock">${Hub.fmt(p.minutes*60)}</b><button class="btn secondary" data-hub="written-timer" id="hub-written-timer-button">开始计时</button><span id="hub-written-progress">已答 ${Object.values(Hub.answers).filter(a=>String(a).trim()).length}/${p.count}</span></div><div><button class="btn primary" data-flow="submit-mixed" ${Hub.busy?'disabled':''}>${Hub.busy?'正在交卷…':this.mixedSaveError?'重试保存作答':Hub.writtenMeta?(this.writtenDirty?'保存自评':'查看本次成绩'):'交卷并查看解析'}</button>${result||Hub.writtenMeta?`<button class="btn secondary" data-flow="mixed-reference">${review?'隐藏解析':'查看解析'}</button>`:'<span class="hub-form-note">交卷前不显示答案</span>'}${result&&Hub.writtenMeta?.id&&!this.writtenDirty?'<button class="btn secondary" data-flow="archive-attempt-errors">归档本次错题</button>':''}${PublicApp.session.authenticated?'<button class="btn secondary" data-flow="packet-errors">只录入错题 →</button>':result?'<a class="btn secondary" href="#mistakes">本次错题复习</a>':''}</div></div>${result?`<div class="hub-result flow-mixed-result no-print"><strong>${result.objectiveScore}<small> / ${result.objectiveMax} 客观分</small></strong><span>${result.pendingSubjective?'主观题 '+result.subjectiveMax+'分，尚有 '+result.pendingSubjective+'题待批改或自评；完整总分暂不计。':'完整总分 '+result.total+'/100'}<br>${Hub.writtenMeta?.revision&&!this.writtenDirty?'本次作答已保存云端':'本次作答未保存云端，可导出'}</span></div>`:''}<div class="flow-mixed-paper">${p.blocks.map((b,i)=>this.blockHTML(b,i+1,review)).join('')}</div><div class="hub-print-footer">和知 AI · 学校专项训练 · ${this.e(p.schoolName)} · ${this.e(p.createdAt.slice(0,10))}</div>`;
  Hub.restoreWrittenTimer();
  if(typeof ExamWorkspace!=='undefined')ExamWorkspace.attach();
  if(typeof ExamTouch!=='undefined')ExamTouch.attach();
  ExamEditor.attach();
  QualityUI.decorate();
  if(WrittenAttempt.current().pending)document.querySelectorAll('.flow-mixed-paper [data-flow-manual]').forEach(el=>el.disabled=true);
 },
 blockHTML(block,index,review){
  const kind={'cn-mc':'语文单选','cn-multiple':'语文多选','cn-indefinite':'语文不定项','cn-subjective':'语文主观题','math-multiple':'数学多选','math-indefinite':'数学不定项','cn-modern':'现代文阅读','cn-classical':'文言文阅读','cn-poem':'古诗词鉴赏','cn-language':'语言文字运用','cn-literary':'文学文化常识','cn-writing':'语文作文','math-mc':'数学单选','math-fill':'数学填空','math-solution':'数学解答与证明',modern:'现代文阅读',classical:'文言文阅读',poem:'古诗阅读',algebra:'代数与函数',geometry:'几何与向量',counting:'计数与概率',number:'数论与离散',reading:'阅读理解',mc:'语言知识',fill:'语法填空',cloze:'完形填空',ordering:'语篇排序','gap-seven':'七选五',literary:'英语文学与文化常识',correction:'改错','zh-en':'中翻英','en-zh':'英翻中',translation:'翻译',writing:'写作'}[block.kind]||'训练';
  return `<section class="flow-paper-section"><h2>${index}. ${this.e(kind)} <span>${this.e(block.title)}</span></h2>${!block.text&&(block.importId||block.kind==='literary')&&block.source?`<div class="hub-source-note">出处：${this.e(block.source)}${Hub.safeUrl(block.sourceUrl)?` <a href="${this.e(block.sourceUrl)}" target="_blank" rel="noopener noreferrer">原出处</a>`:''}</div>`:''}${block.text?`<article class="reading english-text"><div class="reading-source">${this.e(block.source)}${Hub.safeUrl(block.sourceUrl)?` <a href="${this.e(block.sourceUrl)}" target="_blank" rel="noopener">原文 ↗</a>`:''}</div>${(block.paragraphs||block.text.split('\n\n')).map(p=>`<p>${Hub.safeRich(p)}</p>`).join('')}</article>`:''}${block.questions.map(q=>this.questionHTML(q,review,block.kind)).join('')}</section>`;
 },
 questionHTML(q,review,section){
  let options='';const val=Hub.answers[q.id]||'';const nonEnglishSubjective=/^(cn-|math-)/.test(section)&&q.kind==='writing';
  if(q.kind==='mc')options=`<div class="options" role="radiogroup" aria-label="第 ${q.id} 题">${q.options.map((option,i)=>`<label class="option ${review&&q.answer==='ABCD'[i]?'correct':''} ${review&&val==='ABCD'[i]&&q.answer!==val?'wrong':''}"><input type="radio" name="flow-q-${q.id}" data-flow-answer="${q.id}" value="${'ABCD'[i]}" ${val==='ABCD'[i]?'checked':''}><span class="option-letter">${'ABCD'[i]}</span><span>${Hub.safeRich(q.optionsHtml?.[i]||this.e(option))}</span></label>`).join('')}</div>`;
  else if(['multiple','indefinite'].includes(q.kind))options=`<p class="hub-form-note">${q.kind==='multiple'?'多选（至少两项正确）':'不定项（可能一项或多项正确）'} · 全部选对得分，不计部分分</p><div class="options" role="group" aria-label="第 ${q.id} 题">${q.options.map((option,i)=>`<label class="option ${review&&q.answer.includes('ABCD'[i])?'correct':''} ${review&&val.includes('ABCD'[i])&&!q.answer.includes('ABCD'[i])?'wrong':''}"><input type="checkbox" name="flow-q-${q.id}" data-flow-multi="${q.id}" value="${'ABCD'[i]}" ${val.includes('ABCD'[i])?'checked':''}><span class="option-letter">${'ABCD'[i]}</span><span>${Hub.safeRich(q.optionsHtml?.[i]||this.e(option))}</span></label>`).join('')}</div>`;
  else if(q.kind==='fill')options=`<label class="flow-answer-label">第 ${q.id} 题答案<input data-flow-answer="${q.id}" type="text" value="${this.e(val)}" autocomplete="off" aria-label="第 ${q.id} 题填空答案"></label>`;
  else if(q.kind==='order')options=`<div class="flow-order-paragraphs">${Object.entries(q.paragraphs).map(([letter,text])=>`<p><b>${letter}</b>${this.e(text)}</p>`).join('')}</div><label class="flow-answer-label">${section==='gap-seven'?'依次填写五个选项':'排序答案'}<input data-flow-answer="${q.id}" type="text" maxlength="30" value="${this.e(val)}" placeholder="如CEADB" aria-label="第 ${q.id} 题排序答案"></label>`;
  else options=`${q.text?`<div class="flow-translation-source">${Hub.paragraphs(q.text)}</div>`:''}<label class="hub-field">第 ${q.id} 题作答<textarea rows="${q.kind==='writing'?9:7}" data-flow-answer="${q.id}" placeholder="${PublicApp.session.authenticated?'写下你的原稿；也可在作文与翻译中上传照片。':'写下你的原稿。'}">${this.e(val)}</textarea></label><div class="flow-answer-bottom no-print"><span data-flow-wordcount="${q.id}">${WorkflowEngine.countWords(val)} words</span>${PublicApp.session.authenticated?`<button type="button" class="text-link" data-flow="to-essay" data-question-id="${q.id}">移入主观题档案 →</button>`:''}</div>`;
  if(nonEnglishSubjective)options=`<label class="hub-field">第 ${q.id} 题作答<textarea rows="9" data-flow-answer="${q.id}" placeholder="写下完整答案或解题过程">${this.e(val)}</textarea></label><p class="hub-form-note">参照标准答案及采分点自行核对；本题暂不使用英语 AI 批改。</p>${review?`<label class="flow-answer-label">自评得分（满分 ${q.points}）<input data-flow-manual="${q.id}" type="number" min="0" max="${q.points}" step="0.5" value="${this.e(this.manualScores[q.id]??'')}"></label>`:''}`;
  const outcome=review&&this.mixedResult?.details.find(item=>item.id===q.id);
  const retry=outcome&&['待订正','未答'].includes(outcome.status)
   ? `<button type="button" class="btn secondary no-print" data-flow="retry-question" data-question-id="${this.e(q.id)}">重做本题</button>` : '';
  const reference=['mc','multiple','indefinite'].includes(q.kind)?`${q.answer} · ${q.analysis}`:['fill','order'].includes(q.kind)?`${q.accepted.join(' / ')} · ${q.analysis}`:`${q.analysis||''}${q.reference?'\n\n'+(nonEnglishSubjective?'参考解答':q.kind==='writing'?'参考范文':'参考译文')+'：\n'+q.reference:''}${q.guide?'\n\n思路：\n'+q.guide.join('\n'):''}`;
  return `<article class="question flow-mixed-question ${review?'review':''}"><div class="question-head"><span class="question-num">${q.id}</span><div class="question-stem en">${Hub.safeRich(q.stemHtml||this.e(q.stem))}</div><span class="question-points">${q.points}分</span></div>${typeof q.sourceId==='string'&&q.sourceId.startsWith('private-import:')&&typeof q.source==='string'?`<div class="hub-source-note" data-import-source>出处：${this.e(q.source)}</div>`:''}${options}${['writing','translation'].includes(q.kind)&&!nonEnglishSubjective?AIGrading.placeholder(q.kind,{score:this.manualScores[q.id]??null,maxScore:q.points,questionId:String(q.id),assessment:this.aiGrades[q.id]?.answer===val?this.aiGrades[q.id]:null}):''}${review?`<details class="analysis hub-reference" open><summary>${['writing','translation'].includes(q.kind)?'参考思路':'参考答案与依据'} · ${this.e(q.tag)}</summary><div class="hub-reference-answer">${Hub.paragraphs(reference)}</div>${Array.isArray(q.evidence)?`<div class="hub-source-note"><b>材料依据（生成时快照，待审核）</b>${q.evidence.map(e=>`<p>${this.e(e.title)} · ${this.e(e.version)} · 第${this.e(e.paragraph)}段：${this.e(e.quote)}</p>`).join('')}</div>`:''}${q.difficulty?`<div class="hub-source-note">难度：${this.e(q.difficulty.label)} · ${this.e(q.difficulty.status)}<br>${this.e(q.difficulty.reason)}</div>`:''}${retry}</details>`:''}</article>`;
 },
 retryQuestion(button){
  const packet=Hub.packet;
  const block=packet.blocks.find(block=>block.questions.some(q=>String(q.id)===button.dataset.questionId));
  const q=block?.questions.find(q=>String(q.id)===button.dataset.questionId);
  if(!q||!Hub.review)return;
  const dialog=document.createElement('dialog');
  dialog.setAttribute('aria-label','重做第 '+q.id+' 题');
  const choices=Array.isArray(q.options)?q.options.map((option,i)=>
   `<label class="option"><input name="choice" type="${q.kind==='mc'?'radio':'checkbox'}" value="${'ABCD'[i]}">${'ABCD'[i]}　${Hub.safeRich(q.optionsHtml?.[i]||this.e(option))}</label>`).join(''):'';
  const nextQuestion=[...(this.mixedResult?.details||[])].find(item=>Number(item.id)>Number(q.id)&&['待订正','未答'].includes(item.status));
  dialog.className='exam-retry-dialog';
  dialog.innerHTML=`<form><h2>重做第 ${this.e(q.id)} 题</h2>${block.text?'<details><summary>查看材料</summary>'+Hub.paragraphs(block.text)+'</details>':''}
   <div class="question-stem">${Hub.safeRich(q.stemHtml||this.e(q.stem))}</div>
   ${q.paragraphs?Object.entries(q.paragraphs).map(([key,text])=>'<p>'+this.e(key)+'　'+this.e(text)+'</p>').join(''):''}
   ${choices||'<label>答案<input name="answer" required autocomplete="off"></label>'}
   <p role="status"></p><button class="btn primary">核对本次作答</button>
   <button type="button" class="btn secondary" data-return>返回原题</button>
   ${nextQuestion?'<button type="button" class="btn secondary" data-next-review hidden>下一道待订正题</button>':''}</form>`;
  button.after(dialog);
  const form=dialog.querySelector('form'),status=form.querySelector('[role=status]');
  const next=dialog.querySelector('[data-next-review]');
  form.oninput=()=>{status.textContent='';if(next)next.hidden=true;};
  form.onsubmit=event=>{
   event.preventDefault();
   const data=new FormData(form),answer=choices?data.getAll('choice').join(''):String(data.get('answer')||'').trim();
   if(!answer){status.textContent='请先作答。';return;}
   const score=WorkflowEngine.grade({subject:packet.subject,blocks:[{questions:[q]}],count:1},{[q.id]:answer});
   if(next)next.hidden=false;
   if(Hub.writtenMeta?.id)this.rememberCorrection(Hub.writtenMeta.id,packet.title,q.id,score.correct>0);
   status.textContent=score.correct?'本次作答正确。':'本次作答有误，可再试一次或返回原题查看解析。';
  };
  dialog.querySelector('[data-return]').onclick=()=>dialog.close();
  if(next)next.onclick=()=>{
   dialog.onclose=null;
   dialog.close();
   dialog.remove();
   ExamWorkspace.openCorrection(nextQuestion.id);
  };
  dialog.onclose=()=>{dialog.remove();button.focus();};
  dialog.showModal();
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
 async renderArchive(){
  const token=++Hub.routeToken;$('#screen').innerHTML='<div class="loading">正在读取私人云端档案…</div>';
  try{const result=await Hub.api();if(token!==Hub.routeToken||currentView!=='saved')return;this.archiveRecords=result.records;this.archiveNext=result.next;$('#screen').innerHTML=`<div class="page-heading page-heading--split"><div><h1>学习档案</h1><p>训练卷、预设、错题、作文与作答记录集中保存在当前账户。</p></div><div class="page-actions"><a class="btn primary" href="#studio">新建训练</a><button class="btn secondary" data-hub="import-packet">导入训练卷</button><a class="btn secondary" href="#report">学习报告</a></div></div><div class="archive-toolbar"><div class="hub-filter-bar"><label>学校<select id="flow-archive-school"><option value="all">全部学校</option>${Hub.schoolOptions('none')}</select></label><label>类型<select id="flow-archive-kind"><option value="all">全部档案</option>${Object.entries(this.kindNames()).map(([k,n])=>`<option value="${k}">${n}</option>`).join('')}</select></label><label>检索<input id="flow-archive-query" type="search" placeholder="名称或知识点"></label></div><div class="archive-tools"><a class="text-link" href="#feedback">我的反馈</a><a class="text-link" href="#mistakes">错题快录</a><a class="text-link" href="#writing">整理作文</a><button class="text-link" data-hub="backup-legacy">备份本机旧练习</button></div></div><div id="flow-archive-results"></div><button class="btn secondary flow-space" data-flow="archive-more" id="flow-archive-more" ${this.archiveNext?'':'hidden'}>加载更多</button><p class="archive-note">旧版三科作答仍保留在本机。</p>`;this.filterArchive();}catch(e){if(token===Hub.routeToken)Hub.errorPage(e.message);}
 },
 kindNames(){return {packet:'训练卷',preset:'个人预设','error-set':'错题档案',essay:'作文与翻译','oral-attempt':'口试复盘','written-attempt':'笔试作答','review-attempt':'错题复习','legacy-backup':'旧版备份'};},
 recordLink(r){return '#'+({packet:'packet/',preset:'preset/','error-set':'mistake/',essay:'essay/'}[r.kind]||'attempt/')+r.id;},
 filterArchive(){const s=$('#flow-archive-school').value,k=$('#flow-archive-kind').value,q=$('#flow-archive-query').value.trim().toLowerCase(),records=this.archiveRecords.filter(r=>(s==='all'||s===r.schoolId)&&(k==='all'||k===r.kind));$('#flow-archive-results').innerHTML=records.length?`<div class="record-list">${records.map((r,i)=>`<article class="record-row"><span class="record-index">${String(i+1).padStart(2,'0')}</span><span class="hub-record-kind">${this.kindNames()[r.kind]||'档案'}</span><div class="record-detail"><h3>${this.e(r.title)}</h3><p>${this.e(Hub.schoolById(r.schoolId)?.short||'旧版三科')} · ${Hub.dateText(r.updatedAt,true)} · v${r.revision}</p></div><a class="btn secondary" href="${this.e(this.recordLink(r))}">打开</a></article>`).join('')}</div>`:'<div class="empty-state"><span class="empty-mark">▤</span><h2>还没有匹配的档案</h2><p>保存一份训练卷、错题或作文后，可以在这里继续查看。</p></div>';},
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
 input(event){const el=event.target;if(el.id==='flow-archive-query'){clearTimeout(this.archiveSearchTimer);this.archiveSearchTimer=setTimeout(()=>this.loadArchive(true),300);};this.answerInput(el);MistakeUI.input(event);if(typeof WritingUI!=='undefined')WritingUI.input(event);},
 answerInput(el){
  if(el.hasAttribute('data-flow-answer')||el.hasAttribute('data-flow-multi')){const id=el.dataset.flowAnswer||el.dataset.flowMulti,value=el.hasAttribute('data-flow-multi')?Array.from(el.closest('.options').querySelectorAll('input:checked'),box=>box.value).sort().join(''):el.value;if(Hub.answers[id]===value)return;WrittenAttempt.edited();if(Hub.answers[id]!==value){delete this.aiGrades[id];el.closest?.('.flow-mixed-question')?.querySelector('.ai-grading-result')?.remove();}if(Hub.answers[id]!==value&&['writing','translation'].includes(Hub.packet.blocks.flatMap(b=>b.questions).find(q=>String(q.id)===id)?.kind))delete this.manualScores[id];Hub.answers[id]=value;this.mixedResult=null;this.mixedSaveError='';const count=document.querySelector(`[data-flow-wordcount="${id}"]`);if(count)count.textContent=WorkflowEngine.countWords(value)+' words';if($('#hub-written-progress'))$('#hub-written-progress').textContent=`已答 ${Object.values(Hub.answers).filter(a=>String(a).trim()).length}/${Hub.packet.count}`;if($('.flow-mixed-result'))$('.flow-mixed-result').remove();this.saveDraft();if(typeof ExamWorkspace!=='undefined')ExamWorkspace.updateCard();const manual=document.querySelector(`[data-flow-manual="${id}"]`);if(manual&&!Object.hasOwn(this.manualScores,id))manual.value='';}
  if(el.hasAttribute('data-flow-manual')){if(WrittenAttempt.current().pending){el.value=this.manualScores[el.dataset.flowManual]??'';toast('请先重试并确认上一次保存。');return;}const q=Hub.packet.blocks.flatMap(b=>b.questions).find(q=>String(q.id)===el.dataset.flowManual);if(!q)return;const v=el.value;if(v!==''&&(!Number.isFinite(Number(v))||Number(v)<0||Number(v)>q.points)){el.value=this.manualScores[q.id]??'';toast('自评得分须在本题分值范围内。');return;}if(v==='')delete this.manualScores[q.id];else this.manualScores[q.id]=v;WrittenAttempt.markChanged();this.saveDraft();this.mixedResult=null;this.mixedSaveError='';if($('.flow-mixed-result'))$('.flow-mixed-result').remove();}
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
async loadArchive(reset=false){
  const container=$('#flow-archive-results'),more=$('#flow-archive-more');if(!container||this.archiveLoading&&!reset)return;const serial=this.archiveSerial=(this.archiveSerial||0)+1,token=Hub.routeToken;this.archiveLoading=true;more.disabled=true;
  const params=new URLSearchParams();const school=$('#flow-archive-school').value,kind=$('#flow-archive-kind').value,query=$('#flow-archive-query').value.trim();
  if(school!=='all')params.set('schoolId',school);if(kind!=='all')params.set('kind',kind);if(query)params.set('q',query);
  if(!reset&&this.archiveNext){params.set('beforeTime',this.archiveNext.time);params.set('beforeId',this.archiveNext.id);}
  try{const result=await Hub.api('?'+params.toString());if(serial!==this.archiveSerial||token!==Hub.routeToken||$('#flow-archive-results')!==container)return;this.archiveRecords=reset?result.records:[...new Map([...this.archiveRecords,...result.records].map(r=>[r.id,r])).values()];this.archiveNext=result.next;this.filterArchive();more.hidden=!this.archiveNext;}catch(e){if(serial===this.archiveSerial&&token===Hub.routeToken)toast(e.message);}finally{if(serial===this.archiveSerial){this.archiveLoading=false;more.disabled=false;}}
 },
};
