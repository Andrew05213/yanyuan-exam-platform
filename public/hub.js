'use strict';
const Hub={
  data:null,school:'pku',packet:null,packetMeta:null,writtenMeta:null,answers:{},review:false,
  drafts:new Map(),draft:null,timer:null,routeToken:0,busy:false,saveError:'',
  e:s=>escapeHTML(s==null?'':s),
  schoolById(id){return this.data.schools.find(s=>s.id===id);},
  schoolLabel(s){return s.short+' · '+(this.data.languages[this.languageFor(s.id)]?.label||s.track);},
  dateText(iso,withTime=false){return new Date(iso).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',year:'numeric',month:'numeric',day:'numeric',...(withTime?{hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false}:{})});},
  id(prefix){
    if(typeof crypto.randomUUID==='function')return prefix+'-'+crypto.randomUUID();
    const bytes=crypto.getRandomValues(new Uint8Array(16));bytes[6]=(bytes[6]&15)|64;bytes[8]=(bytes[8]&63)|128;
    const hex=[...bytes].map(n=>n.toString(16).padStart(2,'0')).join('');
    return prefix+'-'+[hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20)].join('-');
  },
  fmt:s=>String(Math.floor(Math.max(0,s)/60)).padStart(2,'0')+':'+String(Math.floor(Math.max(0,s)%60)).padStart(2,'0'),
  paragraphs(text,cls=''){return String(text||'').split(/\n\s*\n/).map(p=>`<p class="${cls}">${this.e(p).replace(/\n/g,'<br>')}</p>`).join('');},
  safeUrl(url){try{const u=new URL(url);return u.protocol==='https:'?u.href:'';}catch{return '';}},
  async api(path='',body){
    const controller=new AbortController();const timeout=setTimeout(()=>controller.abort(),20000);
    try{
      const response=await StudySession.request('/api/archive'+path,{method:body?'POST':'GET',headers:body?{'Content-Type':'application/json'}:undefined,body:body?JSON.stringify(body):undefined,signal:controller.signal,credentials:'same-origin'});
      if(!response.headers.get('content-type')?.includes('application/json'))throw Error('云端连接需要重新登录，请保留当前页面并先导出内容。');
      const json=await response.json();if(!response.ok)throw Object.assign(Error(json.error||'云端操作未完成'),{status:response.status});return json;
    }catch(error){if(error.name==='AbortError')throw Error('云端响应超时，内容仍在当前页面，可重试或先导出。');throw error;}finally{clearTimeout(timeout);}
  },
  async store(kind,schoolId,title,payload,meta){
    const id=meta?.id||this.id(kind),expectedRevision=meta?.revision||0;
    const retryMode=meta?.id&&kind!=='written-attempt'?'exact-v1':undefined;
    const result=await this.api('',{id,kind,schoolId,title,payload,expectedRevision,retryMode});
    if(result.record?.id!==id||result.record?.revision!==expectedRevision+1)throw Error('档案回执与请求不一致，请先核对云端档案。');
    return result.record;
  },
  init(data){
    this.data=data;
    $('#screen').addEventListener('click',event=>this.click(event));
    $('#screen').addEventListener('submit',event=>{if(event.target.id==='hub-studio'){event.preventDefault();this.generate(event.target);}});
    $('#screen').addEventListener('change',event=>this.change(event));
    $('#screen').addEventListener('input',event=>this.input(event));
    $('#screen').addEventListener('toggle',event=>{if(event.target.classList?.contains('hub-reference')&&event.target.open&&this.draft&&$('#hub-answer')&&!this.draft.referenceSeen){this.draft.referenceSeen=true;this.markDirty();}},true);
    $('#hub-import-file').addEventListener('change',event=>this.importPacket(event));
    document.addEventListener('visibilitychange',()=>{if(document.hidden)this.pauseTimer();});
    window.addEventListener('pagehide',()=>this.pauseTimer());
    setInterval(()=>this.tick(),500);
  },
  leave(){if(typeof ExamSync!=='undefined')ExamSync.detach();this.routeToken++;this.pauseTimer();if(typeof OralCapture!=='undefined')OralCapture.leave();},
  page(view,title){
    if(typeof ExamSync!=='undefined')ExamSync.detach();
    if(typeof OralCapture!=='undefined')OralCapture.leave();
    if(currentPaper)pauseAll();currentPaper=null;currentView=view;this.pauseTimer();
    document.querySelectorAll('[data-view]').forEach(el=>{el.classList.toggle('active',el.dataset.view===view);el.setAttribute('aria-current',el.dataset.view===view?'page':'false');});
    this.routeToken++;if(typeof setBreadcrumb==='function')setBreadcrumb(view,title);else $('#breadcrumb').textContent='备考空间 / '+title;window.scrollTo({top:0,behavior:'instant'});
  },
  route(hash){
    if(hash.startsWith('school/')){
      const [,id,language]=hash.split('/'),school=this.schoolById(id);
      if(!school || (language&&!school.languageIds.includes(language)))return false;
      this.school=id;SchoolTracks.setLinkedLanguage(id,language);
      this.page('schools',this.schoolLabel(school));this.renderSchool(school);return true;
    }
    if(hash.startsWith('task/')){const [,schoolId,id,explicit]=hash.split('/'),url=new URL(location.href),wanted=url.searchParams.get('readingPractice'),work=url.searchParams.get('readingWork'),linkedTask=url.searchParams.get('readingTask'),school=this.schoolById(schoolId);if(!school||explicit&&!school.languageIds.includes(explicit))return false;
      const matchesTask=linkedTask===id&&(!explicit||explicit===wanted),languageId=explicit||(school.languageIds.includes(wanted)&&(!linkedTask||matchesTask)?wanted:this.languageFor(schoolId));
      const item=school?HubEngine.oralPool(this.data,schoolId,languageId).find(q=>q.id===id):null;if(!item)return false;if(explicit)SchoolTracks.setLinkedLanguage(schoolId,explicit);const linked=matchesTask&&work&&/^[A-Za-z0-9_-]{1,100}$/.test(work)?{workId:work,languageId}:null;this.school=schoolId;this.page('oral','口试训练');const chief=url.searchParams.get('chiefInterview');
      if(item.type==='personal'&&/^[0-2]$/.test(chief||'')){
        const token=this.routeToken;
        $('#screen').textContent='正在读取个人综述追问…';
        StudySession.request('/api/study-chief?view=handoffs',{credentials:'same-origin',cache:'no-store'}).then(response=>{
          if(!response.ok)throw Error();return response.json();
        }).then(data=>{
          if(token!==this.routeToken)return;
          const question=data.interview.questions[Number(chief)];
          if(!question||data.interview.task!==id)throw Error();
          this.renderTask({...item,id:item.id+'-chief-'+data.interview.revision+'-'+chief,title:'个人综述追问',
            prompt:question.question+'\n\n综述节选：'+question.excerpt},schoolId,null,null,{languageId});
        }).catch(()=>{if(token===this.routeToken)this.errorPage('未找到这条综述追问，请从学习统筹重新打开。');});
        return true;
      }
      this.renderTask(item,schoolId,null,null,linked||{languageId});return true;}
    if(hash.startsWith('packet/')){this.page('saved','训练卷');this.loadPacket(hash.slice(7));return true;}
    if(hash.startsWith('run/')){const [,id,index]=hash.split('/');this.page('oral','组合口试');this.loadRun(id,Number(index));return true;}
    return false;
  },
  typesFor(schoolId, pool = HubEngine.oralPool(this.data, schoolId, this.languageFor(schoolId))){
    const types = new Set(pool.map(item => item.type))
    return Object.keys(this.data.types).filter(type=>types.has(type));
  },
  renderSchools(){SchoolWorkspace.renderDirectory();},
  renderSchool(school){SchoolWorkspace.renderSchool(school);},
  taskCard(item,schoolId,languageId){const suffix=languageId?'/'+this.e(languageId):'';return `<article class="hub-task-card"><div class="hub-card-meta"><span>${this.e(this.data.types[item.type])}</span><span>${this.e(item.level)}</span></div><h3><a href="#task/${schoolId}/${item.id}${suffix}">${this.e(item.title)}</a></h3><p>${this.e(item.prompt.slice(0,95))}${item.prompt.length>95?'…':''}</p><div class="hub-task-bottom"><span>${this.e(item.language)}</span><a href="#task/${schoolId}/${item.id}${suffix}" aria-label="开始练习：${this.e(item.title)}">开始</a></div></article>`;},
  renderBaseStudio(oralOnly=false){
    this.oralOnly=oralOnly
    const screen=$('#screen')
    StudyHome.clear(screen)
    screen.replaceChildren()
    this.studioFields()
  },
  studioFields(){
    const id=$('#hub-school')?.value||this.school
    this.school=id
    const school=this.schoolById(id),language=this.languageFor(id)
    const types=this.typesFor(id)
    const oldType=$('#hub-type')?.value,oldSubject=$('#hub-subject')?.value
    const type=types.includes(oldType)?oldType:'session'
    const level=$('#hub-studio [name=level]')?.value||'all'
    const pool=HubEngine.oralPool(this.data,id,language)
    StudyHome.show($('#screen'),StudyExams.BaseStudio,{
      school,language,languages:this.data.languages,oralOnly:this.oralOnly,
      schools:this.data.schools.map(s=>({id:s.id,label:this.schoolLabel(s)})),
      mode:$('#hub-mode')?.value||'oral',subject:school.subjects.includes(oldSubject)?oldSubject:school.subjects[0],
      scope:$('#hub-scope')?.value||'mixed',level,type,pool:pool.length,
      types:types.map(key=>({id:key,label:this.data.types[key]})),
      recipe:HubEngine.oralRecipe(this.data,id,language).map(key=>this.data.types[key]||'目标语种国别（待补充）').join(' → '),
      available:pool.filter(q=>q.type===type&&(level==='all'||q.level===level)).length,
      count:Number($('#hub-count')?.value||3),authenticated:PublicApp.session.authenticated,
    })
  },
  oralFields(){this.studioFields()},
  writtenFields(){this.studioFields()},
  scopeFields(){this.studioFields()},
  async generate(form){
    if(this.busy)return;const fd=new FormData(form);let packet;
    try{const args={bank,hub:this.data,schoolId:fd.get('school'),level:fd.get('level')||'all',count:Number(fd.get('count'))};packet=fd.get('mode')==='oral'?HubEngine.makeOral({...args,type:fd.get('type'),languageId:this.languageFor(args.schoolId)}):HubEngine.makeWritten({...args,subject:fd.get('subject'),scope:fd.get('scope')||'mixed',minutes:Number(fd.get('minutes'))});const title=String(fd.get('title')||'').trim();if(title)packet.title=title;}catch(error){$('#hub-studio-status').textContent=error.message;toast(error.message);return;}
    await this.createPacket(packet);
  },
  async createPacket(packet,stillHere){return PacketDelivery.create(packet,stillHere);},
  loading(label){
    const screen=$('#screen')
    if(typeof StudyHome!=='undefined')StudyHome.clear(screen)
    const status=document.createElement('div')
    status.className='loading'
    status.setAttribute('role','status')
    status.textContent=label
    screen.replaceChildren(status)
  },
  async loadPacket(id){
    const token=++this.routeToken;
    if(this.packet?.id===id){this.renderPacket();return;}
    this.loading('正在读取云端训练卷…');
    try{const record=await this.api('?id='+encodeURIComponent(id));if(token!==this.routeToken||!location.hash.endsWith(id))return;if(record.kind!=='packet')throw Error('这是一份练习记录，请从云端档案打开。');this.validatePacket(record.payload);PacketDelivery.forget(id);this.packet=record.payload;this.packetMeta=record;this.answers={};this.review=false;this.writtenMeta=null;this.writtenReferenceSeen=false;this.saveError='';this.renderPacket();}catch(error){
      if(token!==this.routeToken||!StudySession.current())return;
      if((!error.status||error.status===404||error.status>=500)&&PacketDelivery.restore(id))this.renderPacket();
      else this.errorPage(error.message);
    }
  },
  mountPacket(extra = {}) {
    const p = this.packet, screen = $('#screen')
    const member = PublicApp.session.authenticated
    // Editors and accessibility helpers own their subtrees only for this
    // visit. Drop all nested mounts before restoring a paper or a receipt.
    StudyHome.clear(screen)
    const props = {
      packet: p, created: this.dateText(p.createdAt),
      saved: !!this.packetMeta?.revision, saveError: this.saveError,
      review: this.review, answers: this.answers, busy: this.busy,
      attemptSaved: !!this.writtenMeta?.revision, hasAttempt: !!this.writtenMeta,
      saveAttemptError: StudyFlow.mixedSaveError, authenticated: member,
      signin: member ? undefined : PublicApp.signin(),
      time: p.kind === 'written' ? this.fmt(p.minutes * 60) : undefined,
      types: this.data.types,
      oralReference: p.kind === 'oral' ? StudyFeedback.OralReference : undefined,
      ...extra,
    }
    StudyHome.show(screen, StudyExams.Packet, props)
    if (props.result || props.score)
      StudyHome.show(screen.querySelector('[data-exam-result]'), StudyExams.Results, props)
  },
  renderPacket() {
    if (this.packet?.schema === 2) return StudyFlow.renderMixed()
    const p = this.packet
    if (!p) return
    this.school = p.schoolId
    const written = p.kind === 'written'
    if (written) WrittenAttempt.restore(p)
    this.mountPacket({ score: written && this.review ? HubEngine.grade(p, this.answers) : null })
    if (written) {
      this.restoreWrittenTimer()
      if (typeof ExamWorkspace !== 'undefined') ExamWorkspace.attach()
    }
    QualityUI.decorate()
  },
  async loadRun(id,index){
    const token=++this.routeToken;
    try{let p=this.packet;if(p?.id!==id){this.loading('正在读取口试组合…');const record=await this.api('?id='+encodeURIComponent(id));if(token!==this.routeToken)return;this.validatePacket(record.payload);this.packet=p=record.payload;this.packetMeta=record;}
      if(p.kind!=='oral'||!Number.isSafeInteger(index)||index<0||index>=p.items.length)throw Error('未找到这项口试任务');this.renderTask(p.items[index],p.schoolId,{packetId:p.id,index,total:p.items.length,languageId:p.languageId||this.schoolById(p.schoolId).defaultLanguageId});
    }catch(error){this.errorPage(error.message);}
  },
  renderOralBank(){OralWorkspace.bank()},
  refreshOralTypes(){OralWorkspace.refresh()},
  filterOral(){OralWorkspace.filter()},
  renderTask(item,schoolId,run=null,loaded=null,linked=null){
    this.school=schoolId;this.activeTask=item;this.activeRun=run;
    const targetLanguageId=loaded?(loaded.payload.targetLanguageId||null):(linked?.languageId||run?.languageId||this.languageFor(schoolId));
    const key=loaded?loaded.id+'@'+loaded.revision:OralAttempt.scope(schoolId,targetLanguageId,item.id,linked?.workId,run);
    if(!this.drafts.has(key)){
      const saved=loaded?.payload
      const draft={key,targetLanguageId,item:HubEngine.clone(item),schoolId,literatureWorkId:saved?.literatureWorkId||linked?.workId||null,
        packetId:run?.packetId||saved?.packetId||null,answer:saved?.answer||'',audioId:saved?.audioId||null,
        reflection:saved?.reflection||'',nextStep:saved?.nextStep||'',ratings:Array.isArray(saved?.ratings)?[...saved.ratings]:this.data.rubric.map(()=>''),
        reviewer:saved?.reviewer||'ai-pending',referenceSeen:!!saved?.referenceSeen,dirty:false,answerNeedsReview:!!saved?.answerNeedsReview,
        aiAssessment:saved?.aiAssessment,audioFormatIssue:saved?.audioFormatIssue,elapsedSeconds:saved?.elapsedSeconds||0,
        meta:loaded?{id:loaded.id,revision:loaded.revision}:null,archiveId:loaded?.id||null}
      this.drafts.set(key,draft)
      this.restoreOralDraft(draft)
    }
    this.draft=this.drafts.get(key)
    const d=this.draft,total=this.totalScore(d.ratings),guest=!PublicApp.session.authenticated;
    if(!this.timer||this.timer.key!==key)this.timer=OralClock.open(d)
    OralWorkspace.task(item,schoolId,run,d,total,guest)
    this.updateTaskClock();OralAttempt.display(d);if(typeof OralCapture!=='undefined'){OralCapture.attach();OralCapture.refresh(d)}if(typeof OralAudioAnalysis!=='undefined')OralAudioAnalysis.mount(d);
  },
  languageFor(id){return typeof SchoolTracks!=='undefined'?SchoolTracks.language(id):this.schoolById(id)?.defaultLanguageId||null;},
  totalScore(ratings){if(!Array.isArray(ratings)||ratings.length!==this.data.rubric.length||ratings.some((n,i)=>n===''||!Number.isInteger(Number(n))||Number(n)<0||Number(n)>this.data.rubric[i].max))return null;return ratings.reduce((a,n)=>a+Number(n),0);},
  timerRemaining(){const t=this.timer;return t?.running?Math.max(0,Math.min(t.remaining,(t.until-Date.now())/1000)):t?.remaining||0},
  pauseTimer(){
    if(this.timer?.running){
      OralClock.pause(this.timer,this.activeTask)
      this.checkpointOral()
      this.updateTaskClock()
    }
    this.pauseWritten()
  },
  checkpointOral(){
    if(!this.draft||this.timer?.key!==this.draft.key)return
    this.draft.dirty=true
    OralClock.capture(this.timer,this.draft)
    this.persistOralDraft(this.draft)
  },
  pauseWritten(now=Date.now()){
    const timer=this.writtenTimer;
    if(!timer?.running)return;
    const delta=Math.min(timer.remaining,Math.max(0,(now-timer.lastStart)/1000));
    timer.remaining=Math.max(0,timer.remaining-delta);
    timer.elapsed+=delta;
    timer.running=false;
    timer.lastStart=null;
    this.updateWrittenClock();
    if(this.packet?.id===timer.id&&this.packet.kind==='written'&&!this.writtenMeta&&!this.review)StudyFlow.saveDraft();
  },
  startTimer(skip=false){
    const t=this.timer
    if(!t)return
    if(t.running&&!skip){this.pauseTimer();return}
    if(!OralClock.start(t,this.activeTask,skip)){toast('计时已结束，作答和复盘仍可保存。');return}
    this.checkpointOral()
    this.updateTaskClock()
  },
  answerPhase(){this.startTimer(true)},
  tick(){
    const t=this.timer
    if(t?.running){
      const phase=t.phase,checkpoint=Math.floor(t.elapsed/5)
      OralClock.advance(t,this.activeTask)
      if(phase!==t.phase||checkpoint!==Math.floor(t.elapsed/5))this.checkpointOral()
      if(phase!==t.phase)toast(t.phase==='answer'?'准备结束，开始作答。':'本题计时结束，可保存要点与复盘。')
      this.updateTaskClock()
    }
    const w=this.writtenTimer;
    if(w?.running){
      const now=Date.now();
      if(now>=w.until){this.pauseWritten(w.until);toast('专项卷计时结束，请提交核分。');}
      else this.updateWrittenClock();
    }
  },
  updateTaskClock(){
    if(!$('#hub-task-clock')||!this.timer)return;const t=this.timer;
    if($('#hub-hide-source'))$('#hub-hide-source').checked=t.hideSource;
    $('#hub-task-clock').textContent=this.fmt(Math.ceil(this.timerRemaining()));$('#hub-phase').textContent={idle:'尚未开始',prepare:'准备阶段',answer:'作答阶段',finished:'计时结束'}[t.phase];
    $('#hub-task-timer-button').textContent=t.running?'暂停计时':t.phase==='idle'?'开始准备':t.phase==='finished'?'计时已结束':'继续计时';$('#hub-task-timer-button').disabled=t.phase==='finished';
    const panel=$('#hub-source-panel');
    if(panel){
      const masked=!!t.manuallyMasked||(t.phase==='answer'&&t.hideSource&&['zh-en','en-zh'].includes(this.activeTask.type)&&!t.manuallyRevealed)
      panel.classList.toggle('is-masked',masked)
      const text=panel.querySelector('.hub-source-content'),button=$('[data-hub="toggle-source"]')
      if(text){text.hidden=masked;text.setAttribute('aria-hidden',String(masked))}
      if(button){button.textContent=masked?'显示原文':'遮盖原文';button.setAttribute('aria-expanded',String(!masked))}
    }
  },
  restoreWrittenTimer(){if(!this.writtenTimer||this.writtenTimer.id!==this.packet.id)this.writtenTimer={id:this.packet.id,remaining:this.packet.minutes*60,elapsed:0,running:false};this.updateWrittenClock();},
  updateWrittenClock(){if(!$('#hub-written-clock')||!this.writtenTimer)return;const w=this.writtenTimer;$('#hub-written-clock').textContent=this.fmt(Math.ceil(w.running?Math.min(w.remaining,(w.until-Date.now())/1000):w.remaining));$('#hub-written-timer-button').textContent=w.running?'暂停计时':w.remaining<=0?'计时结束':w.elapsed?'继续计时':'开始计时';$('#hub-written-timer-button').disabled=(w.remaining<=0&&!w.running)||!!this.writtenMeta||!!WrittenAttempt.current(this.packet).pending;},
  async saveAttempt(){return OralAttempt.save()},
  async submitWritten(){
    if(this.busy)return;if(!Object.keys(this.answers).length){toast('请先完成至少一道题，再提交核分。');return;}this.pauseTimer();const packet=this.packet,score=HubEngine.grade(packet,this.answers);this.review=true;this.busy=true;
    const payload={schema:1,packet:HubEngine.clone(packet),answers:{...this.answers},...score,elapsedSeconds:WrittenAttempt.elapsed(),referenceSeen:!!this.writtenReferenceSeen,completedAt:new Date().toISOString()};
    const unchanged=()=>this.packet===packet&&JSON.stringify(this.answers)===JSON.stringify(payload.answers);
    try{if(!PublicApp.session.authenticated){toast(`得分 ${score.score}/100，可导出作答。`);return;}const meta=await WrittenAttempt.submit(payload);if(meta&&unchanged())toast(`得分 ${score.score}/100，作答已保存。`);}catch(error){if(unchanged())StudyFlow.mixedSaveError=error.message;toast('核分完成，保存失败，可重试。');}finally{this.busy=false;if(this.packet===packet&&location.hash==='#packet/'+packet.id)this.renderPacket();}
  },
  attemptContext(id){
    if(!id||$('#screen').querySelector('[data-workspace-kind="attempt"]'))return;
    const context=document.createElement('div');context.dataset.workspaceKind='attempt';context.dataset.workspaceId=id;
    const heading=$('#screen').querySelector('header,.page-heading');if(heading)heading.after(context);else $('#screen').prepend(context);
  },
  async loadAttempt(id){
    const token=++this.routeToken;this.loading('正在读取作答与复盘…');
    try{const record=await this.api('?id='+encodeURIComponent(id));if(token!==this.routeToken)return;
      if(typeof StudyFlow!=='undefined'&&StudyFlow.restoreAttempt(record)){this.attemptContext(record.id);return;}
      if(record.kind==='review-attempt'){MistakeReview.answerPage(record);return;}
      if(record.kind==='oral-attempt'){this.renderTask(record.payload.item,record.schoolId,null,record);this.attemptContext(record.id);return;}
      if(record.kind==='written-attempt'){this.validatePacket(record.payload.packet);this.packet=record.payload.packet;this.packetMeta={id:this.packet.id,revision:1};this.writtenMeta=record;this.answers=record.payload.answers||{};this.review=true;this.writtenTimer={id:this.packet.id,remaining:Math.max(0,this.packet.minutes*60-record.payload.elapsedSeconds),elapsed:record.payload.elapsedSeconds,running:false};this.saveError='';this.renderPacket();this.attemptContext(record.id);return;}
      if(record.kind==='legacy-backup'){
        this.loadedLegacy=record
        StudyHome.show($('#screen'),StudyExams.LegacyBackup,{
          date:this.dateText(record.createdAt,true),count:record.payload.attempts?.length||0,
        })
        return
      }
      throw Error('此档案不是练习记录');
    }catch(error){if(token===this.routeToken)this.errorPage(error.message);}
  },
  validatePacket(p){
    if(p?.schema===2)return WorkflowEngine.validatePacket(p);
    if(!p||p.schema!==1||!this.schoolById(p.schoolId)||!['written','oral'].includes(p.kind)||typeof p.title!=='string'||!Number.isSafeInteger(p.count)||p.count<1||p.count>100)throw Error('训练卷格式不受支持。');
    if(p.kind==='oral'){if(!Array.isArray(p.items)||p.items.length!==p.count||p.items.some(q=>typeof q.id!=='string'||typeof q.title!=='string'||typeof q.prompt!=='string'||!Array.isArray(q.guide)||!Array.isArray(q.followups)||typeof q.reference!=='string'||typeof q.text!=='string'||!Number.isFinite(q.prepSeconds)||q.prepSeconds<1||q.prepSeconds>1800||!Number.isFinite(q.answerSeconds)||q.answerSeconds<1||q.answerSeconds>1800))throw Error('口试训练卷内容不完整。');}
    else{if(!Array.isArray(p.blocks)||!Number.isFinite(p.minutes)||p.minutes<1||p.minutes>240)throw Error('笔试设置不完整。');const qs=p.blocks.flatMap(b=>b.questions||[]);if(qs.length!==p.count||qs.reduce((n,q)=>n+q.points,0)!==100||qs.some((q,i)=>q.id!==i+1||!Array.isArray(q.options)||q.options.length!==4||!['A','B','C','D'].includes(q.answer)||!Number.isInteger(q.points)||q.points<1))throw Error('笔试题量、选项或分值不完整。');}
  },
  backupPractice(packet,raw){
    if(raw==null||packet.kind!=='written')return null;
    if(typeof raw!=='object'||Array.isArray(raw))throw Error('作答备份格式不完整。');
    const questions=new Map(packet.blocks.flatMap(b=>b.questions).map(q=>[String(q.id),q])),answers={},manualScores={};
    for(const [id,value] of Object.entries(raw.answers||{})){const q=questions.get(id);if(!q||typeof value!=='string'||value.length>40000||((!q.kind||q.kind==='mc')&&!['','A','B','C','D'].includes(value))||(['multiple','indefinite'].includes(q.kind)&&value!==''&&(!/^[A-D]{1,4}$/.test(value)||new Set(value).size!==value.length)))throw Error('备份含无效的题号或作答。');answers[id]=value;}
    for(const [id,value] of Object.entries(raw.manualScores||{})){const q=questions.get(id);if(!q||!['writing','translation'].includes(q.kind))throw Error('备份含无效的主观题评分。');if(value==='')continue;if(!['number','string'].includes(typeof value)||!String(value).trim()||!Number.isFinite(Number(value))||Number(value)<0||Number(value)>q.points)throw Error('备份含无效的主观题评分。');manualScores[id]=value;}
    return {answers,manualScores,elapsedSeconds:Number.isFinite(raw.elapsedSeconds)?Math.max(0,Math.min(raw.elapsedSeconds,packet.minutes*60)):0};
  },
  packetBackup(){
    const p=this.packet,w=this.writtenTimer;
    return {format:'yanyuan-packet-v1',packet:p,...(p.kind==='written'?{practice:{answers:{...this.answers},manualScores:p.schema===2?{...StudyFlow.manualScores}:{},elapsedSeconds:(w?.elapsed||0)+(w?.running?(Date.now()-w.lastStart)/1000:0)}}:{})};
  },
  async importPacket(event){if(this.busy){toast('请等待当前操作完成，再导入备份。');event.target.value='';return;}const file=event.target.files[0];if(!file)return;try{if(file.size>1_000_000)throw Error('备份超过1 MB。');const raw=JSON.parse(await file.text());if(raw.format!=='yanyuan-packet-v1')throw Error('请使用本站导出的训练卷JSON。');this.validatePacket(raw.packet);const practice=this.backupPractice(raw.packet,raw.practice),p=HubEngine.clone(raw.packet);delete p.id;p.createdAt=new Date().toISOString();p.title=p.title+'（导入副本）';await this.createPacket(p);if(practice){this.answers=practice.answers;this.writtenTimer={id:this.packet.id,remaining:Math.max(0,p.minutes*60-practice.elapsedSeconds),elapsed:practice.elapsedSeconds,running:false};if(p.schema===2){StudyFlow.renderedPacketId=this.packet.id;StudyFlow.manualScores=practice.manualScores;StudyFlow.mixedResult=null;StudyFlow.mixedSaveError='';}}}catch(error){toast(error.message||'导入失败，文件格式不完整。');}finally{event.target.value='';}},
  download(name,text,type='application/json'){const blob=new Blob([text],{type}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);},
  packetMarkdown(){const p=this.packet;if(p?.schema===2)return StudyFlow.packetMarkdown(p);let out=`# ${p.title}\n\n${p.schoolName}\n\n${p.note}\n\n`;if(p.kind==='oral')for(const [i,q] of p.items.entries()){out+=`## ${i+1}. ${q.title}\n\n${q.prompt}\n\n${q.text}\n\n出处：${q.source.label}${q.source.url?' '+q.source.url:''}\n\n### 参考\n\n${q.guide.join('\n\n')}\n\n${q.reference}\n\n追问：\n\n${q.followups.join('\n\n')}\n\n`;}else for(const b of p.blocks){if(b.text)out+=`## ${b.title}\n\n${b.source||''}\n\n${b.text}\n\n`;for(const q of b.questions)out+=`${q.id}. ${q.stem}\n\n${q.options.map((x,i)=>'ABCD'[i]+'. '+x).join('\n\n')}\n\n`;}
    if(p.kind==='written'){out+='\n# 参考答案与解析\n\n';for(const b of p.blocks)for(const q of b.questions)out+=`${q.id}. ${q.answer} — ${q.analysis}\n\n`;}
    return out;},
  errorPage(message, title = '暂时无法打开') {
    this.pauseTimer()
    const screen = $('#screen')
    if (typeof StudyHome !== 'undefined') StudyHome.clear(screen)
    const notice = document.createElement('div')
    notice.className = 'empty-state'
    notice.setAttribute('role', 'alert')
    const heading = document.createElement('h2')
    heading.textContent = title
    const detail = document.createElement('p')
    detail.textContent = message
    const studio = document.createElement('a')
    studio.className = 'btn primary'
    studio.href = '#studio'
    studio.textContent = '返回组卷工作台'
    const retry = document.createElement('button')
    retry.type = 'button'
    retry.className = 'btn secondary'
    retry.dataset.hub = 'refresh-saved'
    retry.textContent = '重试读取云端档案'
    notice.append(heading, detail, studio, retry)
    screen.replaceChildren(notice)
  },
  change(event){const el=event.target;
    if(['hub-school','hub-mode'].includes(el.id))this.studioFields();if(el.id==='hub-type')this.oralFields();if(el.id==='hub-subject')this.writtenFields();if(el.id==='hub-scope')this.scopeFields();
    if(el.id==='hub-oral-school'){
      this.school=el.value;
      this.refreshOralTypes();return;
    }
    if(['hub-oral-type','hub-oral-level'].includes(el.id))this.filterOral();
    if(el.id==='hub-oral-audio'){this.uploadOralAudio(el);return;}
    if(el.id==='hub-hide-source'){this.timer.hideSource=el.checked;this.checkpointOral();this.updateTaskClock();}
    if(el.hasAttribute('data-hub-question')){if(this.answers[el.dataset.hubQuestion]===el.value)return;WrittenAttempt.edited();this.answers[el.dataset.hubQuestion]=el.value;StudyFlow.saveDraft();if(typeof ExamWorkspace!=='undefined')ExamWorkspace.updateCard();this.review=false;this.writtenMeta=null;$('#hub-written-progress').textContent=`已答 ${Object.keys(this.answers).length}/${this.packet.count}`;if($('.hub-result'))this.renderPacket();}
    if(el.dataset.hubField&&this.draft){this.draft[el.dataset.hubField]=el.value;this.markDirty();}
  },
  input(event){const el=event.target;if(el.id==='hub-oral-query')this.filterOral();if(el.dataset.hubField&&this.draft){this.draft[el.dataset.hubField]=el.value;this.markDirty();}if(el.hasAttribute('data-hub-rating')&&this.draft){this.draft.ratings[Number(el.dataset.hubRating)]=el.value;this.markDirty();$('#hub-total').textContent=this.totalScore(this.draft.ratings)===null?'未评分':this.totalScore(this.draft.ratings)+' / 100';}},
  markDirty(){if(this.draft.aiAssessment&&(this.draft.answerNeedsReview||this.draft.aiAssessment.answer!==this.draft.answer)){this.draft.aiAssessment=undefined;}this.draft.dirty=true;const review=$('#hub-oral-review');if(review)review.hidden=!this.draft.answerNeedsReview;if(typeof AIGrading!=='undefined')AIGrading.buttons();this.persistOralDraft(this.draft);},
  async click(event){const button=event.target.closest('[data-hub]');if(!button)return;const action=button.dataset.hub;
    if(action==='school-studio'){TierStudio.explicit=true;navigate('studio');return;}if(action==='school-oral'){navigate('oral/'+this.school+'/'+this.languageFor(this.school));return;}
    if(action==='school-session'){try{await this.createPacket(HubEngine.makeOral({hub:this.data,schoolId:this.school,languageId:this.languageFor(this.school)}));}catch(error){toast(error.message);}return;}
    if(action==='random-task'){if(!this.filteredItems?.length){toast('当前筛选没有可抽取的任务。');return;}const q=HubEngine.sample(this.filteredItems,1)[0];location.hash=`task/${this.school}/${q.id}/${this.languageFor(this.school)}`;return;}
    if(action==='timer')this.startTimer();if(action==='answer-phase')this.answerPhase();if(action==='finish-task'){this.pauseTimer();this.timer.phase='finished';this.timer.remaining=0;this.checkpointOral();this.updateTaskClock();}
    if(action==='toggle-source'){const panel=$('#hub-source-panel');const masked=panel?.classList.contains('is-masked');this.timer.manuallyMasked=!masked;this.timer.manuallyRevealed=masked;this.updateTaskClock();}
    if(['send-oral','discard-oral','download-oral'].includes(action))return OralCapture.action(action)
    if(action==='delete-oral-audio')await this.deleteOralAudio();
    if(action==='oral-record')await this.startOralRecording();if(action==='oral-record-stop')this.stopOralRecording();
    if(action==='confirm-oral-answer'&&this.draft?.answerNeedsReview){
      this.draft.answerNeedsReview=false;
      this.markDirty();
      $('#hub-answer')?.focus();
    }
    if(action==='save-attempt')await this.saveAttempt();
    if(action==='attempt-export'||action==='export-oral-original')OralAttempt.exportFile(action==='export-oral-original')
    if(action==='again-oral')OralAttempt.again()
    if(action==='fork-oral')await OralAttempt.separate()
    if(action==='written-timer'){const w=this.writtenTimer;if(w.running)this.pauseTimer();else if(w.remaining>0&&!this.writtenMeta&&!WrittenAttempt.current(this.packet).pending){w.running=true;w.lastStart=Date.now();w.until=w.lastStart+w.remaining*1000;this.updateWrittenClock();}}
    if(action==='written-submit')await this.submitWritten();if(action==='written-answers'){this.review=!this.review;if(this.review){this.writtenReferenceSeen=true;this.pauseWritten();StudyFlow.saveDraft();}this.renderPacket();}
    if(action==='packet-json')this.download(this.packet.title+'.json',JSON.stringify(this.packetBackup(),null,2));
    if(action==='packet-markdown')this.download(this.packet.title+'.md',this.packetMarkdown(),'text/markdown;charset=utf-8');
    if(action==='print'){this.pauseTimer();window.print();}
    if(action==='retry-packet-save'){await PacketDelivery.retry(button);return;}
    if(action==='refresh-saved')navigate('saved');
    if(action==='import-packet')$('#hub-import-file').click();
    if(action==='backup-legacy'){
      if(button.disabled||!StudySession.current())return
      const token=this.routeToken
      button.disabled=true
      try{
        await StudyResources.ready(['bank'])
        if(token!==this.routeToken||!StudySession.current())return
        if(!practiceStore||practiceStore.warning||!storageAvailable){toast('请先从本机练习导出原件并核对保存状态。');return}
        const snapshot=FixedAttempts.snapshot(practice,allPapers())
        const intent=await ArchiveIntent.open('legacy-backup',snapshot)
        if(!intent.current()||token!==this.routeToken)return
        await this.store('legacy-backup','legacy','旧版三科练习备份',intent.value,intent.meta)
        intent.finish()
        if(token!==this.routeToken||!intent.current())return
        toast('本机练习副本已保存云端。')
        if(currentView==='saved')StudyFlow.renderArchive()
      }catch(error){if(token===this.routeToken)toast(error.message)}
      finally{if(button.isConnected)button.disabled=false}
    }
    if(action==='download-legacy')this.download('和知 AI_旧版练习备份.json',JSON.stringify(this.loadedLegacy.payload,null,2));
  },

  startOralRecording(){return OralCapture.start()},
  stopOralRecording(){OralCapture.stop()},
  async uploadOralBlob(file,draft,uploadId=this.id('oral-audio')){
    if(!PublicApp.session.authenticated||!StudySession.current())throw Error('请先登录。')
    const owner=PublicApp.session.userId
    const convert=$('#hub-audio-convert')?.checked===true
    const token=this.routeToken
    const here=()=>this.draft===draft&&token===this.routeToken&&owner===PublicApp.session.userId&&StudySession.current()
    if(file.size>20*1024*1024)throw Error('录音最多20 MB。');
    if(this.oralDeleting||this.oralUploading)throw Error('上一段录音正在上传，请稍候。');this.oralUploading=true;
    const controller=new AbortController()
    const timeout=setTimeout(()=>controller.abort(),90000)
    try{
      const uploaded=await StudySession.request('/api/oral-audio',{method:'POST',headers:{'Content-Type':file.type||'application/octet-stream','X-Hezhi-Upload-Id':uploadId},signal:controller.signal,body:file,credentials:'same-origin'});
      const body=await uploaded.json();
      if(!uploaded.ok)throw Error(body.error||'上传失败');
      if(body.id!==uploadId||body.size!==file.size)throw Error('上传回执与原文件不匹配。')
      if(!StudySession.current()||owner!==PublicApp.session.userId)throw Error('请先核对账户。')
      let issue=null;
      if(body.analysisCompatible===false){
        const prepared=typeof OralAudioAnalysis==='undefined'?{file}:await OralAudioAnalysis.prepareUpload(file,convert);
        issue=prepared.issue||'原件已保留，可回放。请启用本机 WAV 转换，或上传 1–300 秒、10 MB 以内的 16 位 PCM WAV。';
        if(prepared.file!==file){
          try{
            const converted=await StudySession.request('/api/oral-audio?id='+encodeURIComponent(body.id),{method:'PUT',signal:controller.signal,body:prepared.file,credentials:'same-origin'});
            issue=converted.ok?null:'WAV 副本未保存，原件已保留，可回放。请重试上传。';
          }catch{issue='WAV 副本未保存，原件已保留，可回放。请重试上传。';}
        }
      }
      if(!StudySession.current()||owner!==PublicApp.session.userId)throw Error('请先核对账户。')
      if((draft.audioId||draft.aiAssessment)&&draft.audioId!==body.id){
        draft.answerNeedsReview=!!draft.answer.trim();
        draft.aiAssessment=undefined;
      }
      draft.audioId=body.id;draft.audioFormatIssue=issue;draft.dirty=true;
      if(here()){this.markDirty();const player=$('#hub-oral-player');if(player){player.hidden=false;player.src='/api/oral-audio?id='+encodeURIComponent(body.id);}const remove=$('[data-hub=delete-oral-audio]');if(remove)remove.hidden=false;if($('#hub-audio-status'))$('#hub-audio-status').textContent='录音已上传，请保存练习记录。';toast('录音已上传，请保存练习记录。');if(typeof OralAudioAnalysis!=='undefined')OralAudioAnalysis.mount(draft);}
      else this.persistOralDraft(draft);
    }catch(error){
      if(error.name==='AbortError')throw Error('上传超时，请重试。')
      throw error
    }finally{clearTimeout(timeout);this.oralUploading=false;}
  },
  uploadOralAudio(input){OralCapture.choose(input)},
  async deleteOralAudio(){
    const d=this.draft;
    if(!d?.audioId||this.oralRecordingDraft||this.oralUploading||this.oralDeleting||this.busy||OralCapture.pending(d))return;
    if(!confirm('永久删除本段录音、WAV 副本和语音测评结果？已填入的文字作答会保留。'))return;
    const audioId=d.audioId,button=$('[data-hub=delete-oral-audio]');
    if(button)button.disabled=true;
    this.oralDeleting=true;OralCapture.refresh(d)
    try{
      const response=await StudySession.request('/api/oral-audio?id='+encodeURIComponent(audioId),{method:'DELETE',credentials:'same-origin'});
      if(!response.ok)throw Error((await response.json()).error||'删除失败，请重试。');
      if(d.audioId===audioId){
        d.audioId=null;d.audioFormatIssue=null;d.dirty=true;
        if(this.draft===d){
          const player=$('#hub-oral-player')
          if(player){player.pause();player.removeAttribute('src');player.load();player.hidden=true;}
          if(button)button.hidden=true;
          if($('#hub-audio-status'))$('#hub-audio-status').textContent='录音已删除，文字作答仍保留。';
          this.markDirty();
          if(typeof OralAudioAnalysis!=='undefined')OralAudioAnalysis.mount(d);
        }else this.persistOralDraft(d);
      }
      toast('录音和语音测评结果已删除。');
    }catch(error){toast(error.message);}
    finally{this.oralDeleting=false;OralCapture.refresh(this.draft);if(button)button.disabled=false;}
  },
  persistOralDraft(d){return OralAttempt.persist(d)},
  oralDraftKey(d){return OralAttempt.storageKey(d)},
  restoreOralDraft(d){return OralAttempt.restore(d)},
  clearOralDraft(d){return OralAttempt.clear(d)},
};
