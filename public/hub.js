'use strict';
const Hub={
  data:null,school:'pku',packet:null,packetMeta:null,writtenMeta:null,answers:{},review:false,
  records:[],drafts:new Map(),draft:null,timer:null,routeToken:0,busy:false,saveError:'',
  e:s=>escapeHTML(s==null?'':s),
  schoolById(id){return this.data.schools.find(s=>s.id===id);},
  schoolLabel(s){return s.short+' · '+(s.id==='speit'?'法语':s.track);},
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
  sourceLink(item){const url=this.safeUrl(item.source?.url);return `${this.e(item.source?.label||'原创训练材料')}${url?` <a href="${this.e(url)}" target="_blank" rel="noopener" class="text-link">原文 ↗</a>`:''}`;},
  async api(path='',body){
    const controller=new AbortController();const timeout=setTimeout(()=>controller.abort(),20000);
    try{
      const response=await StudySession.request('/api/archive'+path,{method:body?'POST':'GET',headers:body?{'Content-Type':'application/json'}:undefined,body:body?JSON.stringify(body):undefined,signal:controller.signal,credentials:'same-origin'});
      if(!response.headers.get('content-type')?.includes('application/json'))throw Error('云端连接需要重新登录，请保留当前页面并先导出内容。');
      const json=await response.json();if(!response.ok)throw Error(json.error||'云端操作未完成');return json;
    }catch(error){if(error.name==='AbortError')throw Error('云端响应超时，内容仍在当前页面，可重试或先导出。');throw error;}finally{clearTimeout(timeout);}
  },
  async store(kind,schoolId,title,payload,meta){
    const result=await this.api('',{id:meta?.id||this.id(kind),kind,schoolId,title,payload,expectedRevision:meta?.revision||0});
    return result.record;
  },
  init(data){
    this.data=data;
    const count=document.querySelector('[data-view="oral"] .nav-count');if(count)count.textContent=data.oralItems.length;
    $('#screen').addEventListener('click',event=>this.click(event));
    $('#screen').addEventListener('submit',event=>{if(event.target.id==='hub-studio'){event.preventDefault();this.generate(event.target);}});
    $('#screen').addEventListener('change',event=>this.change(event));
    $('#screen').addEventListener('input',event=>this.input(event));
    $('#screen').addEventListener('toggle',event=>{if(event.target.classList?.contains('hub-reference')&&event.target.open&&this.draft){this.draft.referenceSeen=true;this.markDirty();}},true);
    $('#hub-import-file').addEventListener('change',event=>this.importPacket(event));
    document.addEventListener('visibilitychange',()=>{if(document.hidden)this.pauseTimer();});
    window.addEventListener('pagehide',()=>this.pauseTimer());
    setInterval(()=>this.tick(),500);
  },
  leave(){if(typeof ExamSync!=='undefined')ExamSync.detach();this.routeToken++;this.pauseTimer();if(this.oralRecorder?.state==='recording'){this.oralRecordingDraft=null;this.oralRecorder.stop();}},
  page(view,title){
    if(typeof ExamSync!=='undefined')ExamSync.detach();
    if(this.oralRecorder?.state==='recording'){this.oralRecordingDraft=null;this.oralRecorder.stop();}
    if(currentPaper)pauseAll();currentPaper=null;currentView=view;this.pauseTimer();
    document.querySelectorAll('[data-view]').forEach(el=>{el.classList.toggle('active',el.dataset.view===view);el.setAttribute('aria-current',el.dataset.view===view?'page':'false');});
    this.routeToken++;if(typeof setBreadcrumb==='function')setBreadcrumb(view,title);else $('#breadcrumb').innerHTML='备考空间 <i>/</i> '+this.e(title);window.scrollTo({top:0,behavior:'instant'});
  },
  route(hash){
    if(hash.startsWith('school/')){const school=this.schoolById(hash.slice(7));if(!school)return false;this.school=school.id;this.page('schools',this.schoolLabel(school));this.renderSchool(school);return true;}
    if(hash.startsWith('task/')){const [,schoolId,id]=hash.split('/'),url=new URL(location.href),wanted=url.searchParams.get('readingPractice'),work=url.searchParams.get('readingWork'),linkedTask=url.searchParams.get('readingTask'),school=this.schoolById(schoolId),matchesTask=linkedTask===id,languageId=school?.languageIds?.includes(wanted)&&(!linkedTask||matchesTask)?wanted:this.languageFor(schoolId);const item=school?HubEngine.oralPool(this.data,schoolId,languageId).find(q=>q.id===id):null;if(!item)return false;const linked=matchesTask&&work&&/^[A-Za-z0-9_-]{1,100}$/.test(work)?{workId:work,languageId}:null;this.school=schoolId;this.page('oral','口试训练');const chief=url.searchParams.get('chiefInterview');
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
    if(hash.startsWith('attempt/')){this.page('saved','练习复盘');this.loadAttempt(hash.slice(8));return true;}
    return false;
  },
  render(view){if(view==='schools')this.renderSchools();if(view==='studio')this.renderStudio();if(view==='oral')this.renderOralBank();if(view==='saved')this.renderSaved();},
  schoolOptions(selected=this.school){return this.data.schools.map(s=>`<option value="${s.id}" ${s.id===selected?'selected':''}>${this.e(this.schoolLabel(s))}</option>`).join('');},
  levelOptions(){return '<option value="all">全部层级</option><option value="基础">基础</option><option value="进阶">进阶</option><option value="挑战">挑战</option>';},
  typesFor(schoolId){return Object.keys(this.data.types).filter(type=>HubEngine.oralPool(this.data,schoolId,this.languageFor(schoolId)).some(q=>q.type===type));},
  renderSchools(){
    $('#screen').innerHTML=`<section class="home-intro wash-hero" aria-labelledby="home-title">
      <div class="home-intro-copy">
        <h1 id="home-title">和知 AI</h1>
        <p class="page-lead">日本文学研习、读书笔记与高校保送训练。</p>
        <div class="wash-actions">
          <a class="btn primary" href="/reading-notes">进入日本读书笔记 <span aria-hidden="true">↗</span></a>
          <a class="btn secondary" href="/literature">浏览文学研习</a>
        </div>
      </div>
      <img class="wash-landscape" src="/assets/sansui-study.webp" width="1440" height="960" alt="" fetchpriority="high">
    </section>
    <section aria-labelledby="school-directory" class="home-directory">
      <div class="section-top"><h2 id="school-directory">学校中心</h2><span>${this.data.schools.length} 所院校 · ${this.data.oralItems.length} 项口试</span></div>
      <div class="hub-school-grid">${this.data.schools.map(s=>`<article class="hub-school-card" style="--school-color:${s.color}">
        <div class="hub-school-top"><span class="hub-region">${this.e(s.region)}方向</span></div>
        <h3><a href="#school/${s.id}" aria-label="进入${this.e(s.short)}${s.id==='speit'?'':this.e(s.track)}专区">${this.e(s.name)}</a></h3>
        <div class="hub-school-footer"><span>${s.subjects.join(' / ')} · ${HubEngine.oralPool(this.data,s.id,this.languageFor(s.id)).length} 项口试</span>
          <a href="#school/${s.id}" aria-label="进入${this.e(s.short)}专区">进入</a></div>
      </article>`).join('')}</div>
      <details class="help-note"><summary>资料与招生参考</summary><p>${this.e(this.data.policyNote)}</p><p>本站提供非官方训练材料。</p></details>
    </section>`;
  },
  renderSchool(s){
    const items=HubEngine.oralPool(this.data,s.id,this.languageFor(s.id));
    const recipes=s.oralRecipe.map(t=>this.data.types[t]).join(' → ');
    $('#screen').innerHTML=`<a class="back-link" href="#schools">← 学校中心</a><section class="school-masthead" style="--school-color:${s.color}"><div class="school-masthead-top"><span class="school-seal">${this.e(s.short.slice(0,2))}</span><span>${this.e(s.region)} · ${this.e(s.track)}</span></div><h1>${this.e(s.name)}</h1><p>${this.e(s.tagline)}</p><div class="hub-tags">${s.focus.map(f=>`<span>${this.e(f)}</span>`).join('')}</div><div class="hub-heading-actions"><button class="btn primary" data-hub="school-studio">生成训练卷</button><button class="btn secondary" data-hub="school-oral">浏览口试任务</button></div></section><div class="hub-profile-grid"><article class="hub-panel profile-panel"><div class="panel-heading"><span class="hub-kicker">公开要求 · 2026 参考</span><h2>笔试与面试</h2></div><p>${this.e(s.writtenNote)}</p><p>${this.e(s.oralOfficial)}</p><div class="panel-links"><a class="text-link" href="${this.e(s.sourceUrl)}" target="_blank" rel="noopener">${this.e(s.sourceLabel)}</a>${s.secondaryUrl?`<a class="text-link" href="${this.e(s.secondaryUrl)}" target="_blank" rel="noopener">公开转载 / 正文核对</a>`:''}</div></article><article class="hub-panel profile-panel"><div class="panel-heading"><span class="hub-kicker">本站训练设计</span><h2>${this.e(s.profileFocus)}</h2></div><p>${this.e(s.oralTraining)}</p><p class="hub-muted">${this.e(s.userFormat)}</p><div class="hub-tags">${s.focus.map(f=>`<span>${this.e(f)}</span>`).join('')}</div></article></div><section class="school-combo"><div class="section-top"><div><h2>口试组合</h2><p>${this.e(recipes)}；各抽一项。</p></div><button class="text-link" data-hub="school-oral">查看 ${items.length} 项任务</button></div><div class="hub-recipe">${s.oralRecipe.map((t,i)=>`<div><span class="recipe-step">${String(i+1).padStart(2,'0')}</span><div><b>${this.e(this.data.types[t])}</b><span>${items.filter(q=>q.type===t).length} 项可选</span></div></div>`).join('')}</div><button class="btn primary" data-hub="school-session">生成一场口试组合</button></section><div class="section-top hub-space"><div><h2>口试任务</h2><p>可先单练其一，再进入整套组合。</p></div><button class="text-link" data-hub="school-oral">全部 ${items.length} 项</button></div><div class="hub-task-grid">${items.filter(q=>q.type===s.oralRecipe[0]||q.schoolIds.length===1).slice(0,4).map(q=>this.taskCard(q,s.id)).join('')}</div><p class="archive-note">${this.e(this.data.policyNote)}</p>`;
  },
  taskCard(item,schoolId){return `<article class="hub-task-card"><div class="hub-card-meta"><span>${this.e(this.data.types[item.type])}</span><span>${this.e(item.level)}</span></div><h3><a href="#task/${schoolId}/${item.id}">${this.e(item.title)}</a></h3><p>${this.e(item.prompt).slice(0,95)}${item.prompt.length>95?'…':''}</p><div class="hub-task-bottom"><span>${this.e(item.language)}</span><a href="#task/${schoolId}/${item.id}" aria-label="开始练习：${this.e(item.title)}">开始</a></div></article>`;},
  renderStudio(){
    $('#screen').innerHTML=`<div class="page-heading page-heading--split"><div><h1>组卷工作台</h1><p>设定学校、方式与题量，生成后可直接作答。</p></div><a class="btn secondary" href="#saved">学习档案</a></div><div class="studio-layout"><form id="hub-studio" class="hub-panel hub-form studio-form"><div class="form-block"><div class="form-block-head"><span class="form-step">01</span><h2>学校与方式</h2></div><div class="hub-form-pair"><label>目标学校<select name="school" id="hub-school">${this.schoolOptions()}</select></label><label>训练方式<select name="mode" id="hub-mode"><option value="oral">口试组合 / 专项</option><option value="written">笔试专项模拟卷</option></select></label></div><div id="hub-dynamic-fields"></div></div><div class="form-block"><div class="form-block-head"><span class="form-step">02</span><h2>训练卷名称</h2></div><label>名称 <span class="hub-muted">可选</span><input name="title" maxlength="120" placeholder="留空则按学校与训练类型命名"></label></div><div class="hub-form-footer"><button type="submit" class="btn primary" id="hub-generate">生成训练卷</button><span id="hub-studio-status" role="status"></span></div></form><aside class="studio-aside"><div id="studio-outline" class="hub-panel outline-panel"></div><div class="aside-note"><span class="aside-note-rule" aria-hidden="true"></span><p>${PublicApp.session.authenticated?'生成卷保存在学习档案中，可继续作答、导出或打印。':'游客可生成口试组合并逐题计时；需要留存时可导出。'}</p></div></aside></div>`;
    this.studioFields();
  },
  studioOutlineHTML(){
    const s=this.schoolById(this.school);
    return `<span class="eyebrow">当前学校</span><h2>${this.e(s.name)}</h2><p class="outline-track">${this.e(s.track)} · ${this.e(s.region)}</p><div class="hub-tags">${s.focus.map(t=>`<span>${this.e(t)}</span>`).join('')}</div><dl class="outline-list"><div><dt>笔试科目</dt><dd>${s.subjects.join(' / ')}</dd></div><div><dt>口试任务</dt><dd>${HubEngine.oralPool(this.data,s.id,this.languageFor(s.id)).length} 项</dd></div></dl><a class="text-link" href="#school/${s.id}">查看学校专区</a>`;
  },
  studioFields(){
    const school=$('#hub-school').value;this.school=school;const s=this.schoolById(school),mode=$('#hub-mode').value;
    const oldSubject=$('#hub-subject')?.value,oldType=$('#hub-type')?.value;
    $('#hub-dynamic-fields').innerHTML=mode==='oral'?`<label>口试类型<select name="type" id="hub-type"><option value="session">按该校配置组合一场</option>${this.typesFor(school).map(t=>`<option value="${t}" ${oldType===t?'selected':''}>${this.e(this.data.types[t])}</option>`).join('')}</select></label><div class="hub-form-pair"><label>训练层级<select name="level">${this.levelOptions()}</select></label><label>专项抽题数<select name="count" id="hub-count"><option value="1">1 项</option><option value="3" selected>3 项</option><option value="5">5 项</option></select></label></div><p id="hub-pool-info" class="hub-form-note"></p>`:`<label>笔试科目<select name="subject" id="hub-subject">${s.subjects.map(x=>`<option ${x===oldSubject?'selected':''}>${x}</option>`).join('')}</select></label><div id="hub-written-options"></div>`;
    if($('#studio-outline'))$('#studio-outline').innerHTML=this.studioOutlineHTML();
    if(mode==='oral')this.oralFields();else this.writtenFields();
  },
  oralFields(){const type=$('#hub-type').value,s=this.schoolById(this.school);$('#hub-count').disabled=type==='session';$('#hub-pool-info').textContent=type==='session'?s.oralRecipe.map(t=>this.data.types[t]).join(' → ')+'。各抽1项。':`当前学校有 ${this.data.oralItems.filter(q=>q.schoolIds.includes(s.id)&&q.type===type).length} 项；筛选层级后数量可能减少。`;},
  writtenFields(){
    const subject=$('#hub-subject').value,school=this.schoolById(this.school);
    $('#hub-written-options').innerHTML=`${subject==='英语'?'<label>题型范围<select name="scope" id="hub-scope"><option value="mixed">综合：语言知识 + 完整阅读</option><option value="grammar">语言知识：词汇与语法</option><option value="reading">阅读理解：整篇抽取</option><option value="cloze">完形填空：完整一篇</option></select></label>':''}<div class="hub-form-pair"><label>训练层级<select name="level" ${subject==='语文'?'disabled':''}>${this.levelOptions()}</select></label><label>题量<select name="count" id="hub-written-count">${(subject==='语文'?[25]:[5,10,15,20]).map(n=>`<option value="${n}" ${n===(subject==='语文'?25:20)?'selected':''}>${n} 题</option>`).join('')}</select></label></div><label>限时（分钟）<input name="minutes" type="number" value="${subject==='语文'?60:30}" min="1" max="240" required></label><p class="hub-form-note">${this.e(school.writtenNote)}<br>${subject==='语文'?'当前语文为文学素养提升版作家选文整卷，保留一篇中国、一篇外国现代文及全部配套题；本次不会生成新文章。':'本版专项卷统一折合100分，题量与限时属于训练设置。层级为命题标记，未经过实测等值。'}</p>`;
    if(subject==='英语')this.scopeFields();
  },
  scopeFields(){const scope=$('#hub-scope').value;const counts=scope==='cloze'?[15]:scope==='reading'?[5,10,15]:scope==='mixed'?[10,15,20]:[5,10,15,20];$('#hub-written-count').innerHTML=counts.map(n=>`<option value="${n}" ${n===counts.at(-1)?'selected':''}>${n} 题</option>`).join('');},
  async generate(form){
    if(this.busy)return;const fd=new FormData(form);let packet;
    try{const args={bank,hub:this.data,schoolId:fd.get('school'),level:fd.get('level')||'all',count:Number(fd.get('count'))};packet=fd.get('mode')==='oral'?HubEngine.makeOral({...args,type:fd.get('type'),languageId:this.languageFor(args.schoolId)}):HubEngine.makeWritten({...args,subject:fd.get('subject'),scope:fd.get('scope')||'mixed',minutes:Number(fd.get('minutes'))});const title=String(fd.get('title')||'').trim();if(title)packet.title=title;}catch(error){$('#hub-studio-status').textContent=error.message;toast(error.message);return;}
    await this.createPacket(packet);
  },
  async createPacket(packet){
    if(this.busy){toast('上一项保存仍在进行，请稍候。');return;}
    this.busy=true;this.packet={...packet,id:this.id('packet')};this.packetMeta={id:this.packet.id,revision:0};this.writtenMeta=null;this.writtenReferenceSeen=false;this.answers={};this.review=false;this.saveError='';
    const button=$('#hub-generate');if(button){button.disabled=true;button.textContent='正在组卷并保存…';}
    try{if(PublicApp.session.authenticated)this.packetMeta=await this.store('packet',packet.schoolId,packet.title,this.packet,this.packetMeta);}catch(error){this.saveError=error.message;}finally{this.busy=false;}
    location.hash='packet/'+this.packet.id;
  },
  async loadPacket(id){
    const token=++this.routeToken;
    if(this.packet?.id===id){this.renderPacket();return;}
    $('#screen').innerHTML='<div class="loading">正在读取云端训练卷…</div>';
    try{const record=await this.api('?id='+encodeURIComponent(id));if(token!==this.routeToken||!location.hash.endsWith(id))return;if(record.kind!=='packet')throw Error('这是一份练习记录，请从云端档案打开。');this.validatePacket(record.payload);this.packet=record.payload;this.packetMeta=record;this.answers={};this.review=false;this.writtenMeta=null;this.writtenReferenceSeen=false;this.saveError='';this.renderPacket();}catch(error){if(token===this.routeToken)this.errorPage(error.message);}
  },
  safeRich(html){
    const template=document.createElement('template');template.innerHTML=String(html||'');
    const allowed=new Set(['SPAN','BR','STRONG','B','EM','I','SUB','SUP','IMG']);
    const walk=node=>{for(const el of [...node.children]){if(!allowed.has(el.tagName)){el.replaceWith(document.createTextNode(el.textContent));continue;}if(el.tagName==='IMG'){const src=el.getAttribute('src')||'';const alt=el.getAttribute('alt')||'';const w=el.style.width,h=el.style.height;if(!/^math\/[a-f0-9]+\.svg$/.test(src)){el.replaceWith(document.createTextNode(alt));continue;}for(const attr of [...el.attributes])el.removeAttribute(attr.name);el.src=src;el.alt=alt;el.className='formula';if(/^[\d.]+em$/.test(w))el.style.width=w;if(/^[\d.]+em$/.test(h))el.style.height=h;}else{for(const attr of [...el.attributes])el.removeAttribute(attr.name);walk(el);}}};walk(template.content);return template.innerHTML;
  },
  packetTools(){return `<div class="hub-packet-tools no-print"><button class="btn secondary" data-hub="packet-json">导出试卷与作答</button><button class="btn secondary" data-hub="import-packet">导入试卷</button><button class="btn secondary" data-hub="packet-markdown">导出题目与参考</button><button class="btn secondary" data-hub="print">打印 / 存为 PDF</button><a class="text-link" href="#saved">学习档案</a></div>`;},
  renderPacket(){
    const p=this.packet;if(!p)return;this.school=p.schoolId;const isWritten=p.kind==='written';if(isWritten)WrittenAttempt.restore(p);
    $('#screen').innerHTML=`<a class="back-link" href="#school/${this.e(p.schoolId)}">← 学校专区</a><header class="exam-header"><div><span class="eyebrow">训练卷 · ${isWritten?'笔试':'口试'}</span><h1>${this.e(p.title)}</h1><div class="meta">${this.e(p.schoolName)} · ${p.count} ${isWritten?'题 · 100 分 · '+p.minutes+' 分钟':'项口试任务'} · ${this.dateText(p.createdAt)}</div></div><span class="hub-cloud-state ${this.packetMeta?.revision?'saved':'unsaved'}">${this.packetMeta?.revision?'已保存':'未保存'}</span></header>${this.saveError?`<div class="notice no-print">${this.e(this.saveError)} <button class="text-link" data-hub="retry-packet-save">重试保存</button></div>`:''}${this.packetTools()}<details class="help-note"><summary>试卷说明</summary><p>${this.e(p.note)}</p></details>${isWritten?this.writtenPacketHTML():this.oralPacketHTML()}<div class="hub-print-footer">和知 AI · 非官方训练材料 · ${this.e(p.schoolName)} · ${this.e(p.createdAt.slice(0,10))}</div>`;
    if(isWritten){
      this.restoreWrittenTimer();
      if(typeof ExamWorkspace!=='undefined')ExamWorkspace.attach();
    }
  },
  writtenPacketHTML(){
    const p=this.packet,grade=this.review?HubEngine.grade(p,this.answers):null;
    return `${StudyFlow.mixedSaveError?`<div class="notice" role="status">${this.e(StudyFlow.mixedSaveError)} <button type="button" data-hub="written-submit" class="text-link">重试保存作答</button></div>`:''}<div class="hub-written-toolbar no-print"><div><b id="hub-written-clock">${this.fmt(p.minutes*60)}</b><button class="btn secondary" data-hub="written-timer" id="hub-written-timer-button">开始计时</button><span id="hub-written-progress">已答 ${Object.keys(this.answers).length}/${p.count}</span></div><div><button class="btn primary" data-hub="written-submit">核对答案</button><button class="btn secondary" data-hub="written-answers">${this.review?'隐藏参考':'查看参考'}</button></div></div>${grade?`<div class="hub-result no-print"><strong>${grade.score}<small> / 100</small></strong><span>答对 ${grade.correct}/${grade.total} · 未答 ${grade.total-grade.answered} 题<br>${this.writtenMeta?.revision?'本次作答已保存云端':'本次核分尚未保存云端'}</span></div>`:''}<div class="hub-generated-paper flow-mixed-paper" data-legacy-written>${p.blocks.map((block,bi)=>`<section class="flow-paper-section">${block.text?`<article class="reading ${p.subject==='英语'?'english-text':''}"><h3>${this.e(block.title)}</h3><div class="reading-source">${this.e(block.source)}${this.safeUrl(block.sourceUrl)?` <a href="${this.e(block.sourceUrl)}" target="_blank" rel="noopener">出处 ↗</a>`:''}</div>${block.poem?`<p class="poem">${this.e(block.text)}</p>`:(block.paragraphs?.length?block.paragraphs.map(t=>`<p>${this.safeRich(t)}</p>`).join(''):this.paragraphs(block.text))}${block.note?`<div class="reading-note">${this.e(block.note)}</div>`:''}</article>`:''}${block.questions.map(q=>`<article class="question flow-mixed-question ${this.review?'review':''}"><div class="question-head"><span class="question-num">${q.id}</span><div class="question-stem ${p.subject==='英语'?'en':''}">${this.safeRich(q.stemHtml||this.e(q.stem))}</div><span class="question-points">${q.points} 分</span></div><div class="options ${p.subject==='数学'||block.type==='grammar'?'compact':''}" role="radiogroup" aria-label="第 ${q.id} 题">${q.options.map((o,i)=>{const key='ABCD'[i];return `<label class="option ${this.review&&q.answer===key?'correct':''} ${this.review&&this.answers[q.id]===key&&q.answer!==key?'wrong':''}"><input type="radio" name="hub-q-${q.id}" data-hub-question="${q.id}" value="${key}" ${this.answers[q.id]===key?'checked':''}><span class="option-letter">${key}</span><span>${this.safeRich(q.optionsHtml?.[i]||this.e(o))}</span></label>`;}).join('')}</div>${this.review?`<details class="analysis hub-reference" open><summary>正确答案 ${this.e(q.answer)} · ${this.e(q.tag)}</summary><p>${this.safeRich(q.analysisHtml||this.e(q.analysis))}</p></details>`:''}</article>`).join('')}</section>`).join('')}</div>`;
  },
  oralPacketHTML(){return `<div class="hub-session-list">${this.packet.items.map((q,i)=>`<article class="hub-session-item"><div class="hub-session-number">${String(i+1).padStart(2,'0')}</div><div><div class="hub-card-meta"><span>${this.e(this.data.types[q.type])}</span><span>${this.e(q.level)}</span></div><h2>${this.e(q.title)}</h2><p>${this.e(q.prompt).replace(/\n/g,'<br>')}</p><div class="hub-source-note">${this.sourceLink(q)}</div>${q.text?`<div class="hub-packet-passage ${q.language==='English'?'english-copy':''}">${this.paragraphs(q.text)}</div>`:''}<details class="hub-reference"><summary>参考思路与追问</summary>${this.referenceHTML(q)}</details><a class="btn primary no-print" href="#run/${this.packet.id}/${i}">计时练习这一项 ↗</a></div></article>`).join('')}</div>`;},
  referenceHTML(q){return `<div class="hub-reference-body"><h3>参考思路</h3><ol>${(q.guide||[]).map(g=>`<li>${this.e(g)}</li>`).join('')}</ol>${q.terms?.length?`<h3>词汇 / 术语</h3><ul>${q.terms.map(t=>`<li>${this.e(t)}</li>`).join('')}</ul>`:''}<h3>${['zh-en','en-zh'].includes(q.type)?'参考译文':'参考回答 / 组织方法'}</h3><div class="hub-reference-answer">${this.paragraphs(q.reference)}</div><h3>追问</h3><ol>${(q.followups||[]).map(f=>`<li>${this.e(f)}</li>`).join('')}</ol></div>`;},
  async loadRun(id,index){
    const token=++this.routeToken;
    try{let p=this.packet;if(p?.id!==id){$('#screen').innerHTML='<div class="loading">正在读取口试组合…</div>';const record=await this.api('?id='+encodeURIComponent(id));if(token!==this.routeToken)return;this.validatePacket(record.payload);this.packet=p=record.payload;this.packetMeta=record;}
      if(p.kind!=='oral'||!Number.isSafeInteger(index)||index<0||index>=p.items.length)throw Error('未找到这项口试任务');this.renderTask(p.items[index],p.schoolId,{packetId:p.id,index,total:p.items.length,languageId:p.languageId||this.schoolById(p.schoolId).defaultLanguageId});
    }catch(error){this.errorPage(error.message);}
  },
  renderOralBank(){
    $('#screen').innerHTML=`<div class="page-heading page-heading--split"><div><h1>口试训练</h1><p>按学校与题型筛选，独立作答后再展开参考思路。</p></div><button class="btn primary" data-hub="random-task">随机练一道</button></div><div class="filter-panel"><div class="hub-filter-bar"><label>学校<select id="hub-oral-school">${this.schoolOptions()}</select></label><label>题型<select id="hub-oral-type"><option value="all">全部题型</option>${this.typesFor(this.school).map(t=>`<option value="${t}">${this.e(this.data.types[t])}</option>`).join('')}</select></label><label>层级<select id="hub-oral-level">${this.levelOptions()}</select></label><label class="hub-search-label">关键词<input id="hub-oral-query" type="search" placeholder="学校、题型或材料关键词"></label></div><div class="filter-foot"><p id="hub-filter-count" aria-live="polite"></p><span>口试顺序与时长为训练设置</span></div></div><section aria-labelledby="oral-results-title"><h2 id="oral-results-title" class="visually-hidden">口试任务</h2><div class="hub-task-grid" id="hub-oral-results"></div></section>`;this.filterOral();
  },
  filterOral(){
    this.school=$('#hub-oral-school').value;const type=$('#hub-oral-type').value,level=$('#hub-oral-level').value,query=$('#hub-oral-query').value.trim().toLocaleLowerCase();
    this.filteredItems=this.data.oralItems.filter(q=>HubEngine.oralPool(this.data,this.school,this.languageFor(this.school)).some(x=>x.id===q.id)&&(type==='all'||type===q.type)&&(level==='all'||level===q.level)&&(!query||(q.title+' '+q.prompt+' '+q.guide.join(' ')).toLocaleLowerCase().includes(query)));
    $('#hub-filter-count').textContent=`找到 ${this.filteredItems.length} 项任务 · ${this.schoolById(this.school).short}`;
    $('#hub-oral-results').innerHTML=this.filteredItems.length?this.filteredItems.map(q=>this.taskCard(q,this.school)).join(''):'<div class="hub-empty">当前筛选没有匹配任务，请调整关键词或层级。</div>';
  },
  renderTask(item,schoolId,run=null,loaded=null,linked=null){
    this.school=schoolId;this.activeTask=item;this.activeRun=run;
    const targetLanguageId=loaded?(loaded.payload.targetLanguageId||null):(linked?.languageId||run?.languageId||this.languageFor(schoolId));
    const key=loaded?loaded.id+'@'+loaded.revision:schoolId+'|'+targetLanguageId+'|'+item.id+(linked?.workId?'|work:'+linked.workId:'');
    if(!this.drafts.has(key))this.drafts.set(key,{key,targetLanguageId,literatureWorkId:linked?.workId||null,item:HubEngine.clone(item),schoolId,answer:'',audioId:null,reflection:'',nextStep:'',ratings:this.data.rubric.map(()=>''),reviewer:'ai-pending',referenceSeen:false,dirty:false,meta:null,...loaded?.payload,meta:loaded?{id:loaded.id,revision:loaded.revision}:null});
    this.draft=this.drafts.get(key);if(!this.draft.localChecked){this.draft.localChecked=true;this.restoreOralDraft(this.draft);}
    const d=this.draft,total=this.totalScore(d.ratings),guest=!PublicApp.session.authenticated;
    if(!this.timer||this.timer.key!==key)this.timer={key,phase:'idle',remaining:item.prepSeconds,running:false,until:0,elapsed:Number(d.elapsedSeconds)||0,lastStart:null,hideSource:true};
    $('#screen').innerHTML=`<a class="back-link" href="${run?'#packet/'+run.packetId:'#oral'}">← ${run?'返回口试组合':'返回口试题库'}</a><header class="exam-header"><div><span class="eyebrow">口试训练 · ${this.e(this.data.types[item.type])}</span><h1>${this.e(item.title)}</h1><div class="meta">${this.e(item.language)} · ${this.e(item.level)}</div></div><span class="hub-cloud-state ${d.meta?'saved':'unsaved'}" id="hub-draft-state">${guest?'访客练习 · 不上传':d.meta?'已保存云端':'尚未保存'}</span></header><div class="hub-oral-layout"><div>${d.literatureWorkId&&/^[A-Za-z0-9_-]{1,100}$/.test(d.literatureWorkId)?`<div class="toolbar"><a class="btn secondary" href="/literature?work=${encodeURIComponent(d.literatureWorkId)}#reader">返回关联作品与选段</a><a class="btn secondary" href="/reading-notes">打开读书笔记</a></div>`:''}<article class="hub-panel hub-task-prompt"><span class="hub-kicker">题目</span><div class="hub-instruction">${this.e(item.prompt).replace(/\n/g,'<br>')}</div>${item.text?`<div class="hub-source-heading"><span>阅读 / 口译材料</span><button class="text-link" data-hub="toggle-source">显示 / 遮盖原文</button></div><div id="hub-source-panel" class="hub-source-panel ${item.language==='English'?'english-copy':''}"><div class="hub-mask-note">原文已遮盖，先独立作答。</div><div class="hub-source-content">${this.paragraphs(item.text)}</div></div>`:''}<div class="hub-source-note">${this.sourceLink(item)}${item.source?.note?`<br>${this.e(item.source.note)}`:''}</div></article><article class="hub-panel hub-space hub-response"><div class="section-heading"><h2>口试作答与反馈</h2></div>${this.oralAudioHTML(d)}<section class="hub-panel flow-space" aria-labelledby="hub-oral-content-title"><h3 id="hub-oral-content-title">内容质量</h3><label class="hub-field">作答转写 / 口头要点<textarea id="hub-answer" data-hub-field="answer" rows="8" placeholder="粘贴语音转写，或记录回答要点。">${this.e(d.answer)}</textarea></label><div id="hub-oral-review" ${d.answerNeedsReview?'':'hidden'}><p class="notice" role="status">请对照当前录音核对或更新作答文字，再确认用于本次批改。</p><button class="btn secondary" type="button" data-hub="confirm-oral-answer">确认使用当前文字</button></div>${AIGrading.placeholder('oral',{assessment:!d.answerNeedsReview&&d.aiAssessment?.answer===d.answer?d.aiAssessment:null})}</section><div class="hub-form-pair"><label class="hub-field">本次问题<textarea data-hub-field="reflection" rows="4" placeholder="漏译、论证或表达上的问题">${this.e(d.reflection)}</textarea></label><label class="hub-field">下次改进<textarea data-hub-field="nextStep" rows="4" placeholder="写下一条可执行的改进">${this.e(d.nextStep)}</textarea></label></div><details class="hub-reference"><summary>展开参考思路、参考回答与追问</summary>${this.referenceHTML(item)}</details></article></div><aside class="hub-oral-rail"><div class="hub-panel hub-clock-card"><div class="clock-meta"><span class="hub-kicker" id="hub-phase">准备阶段</span><span class="rail-note">训练计时</span></div><div class="hub-clock" id="hub-task-clock">${this.fmt(this.timer.remaining)}</div><p class="clock-hint">准备 ${this.fmt(item.prepSeconds)} / 作答 ${this.fmt(item.answerSeconds)}</p><div class="clock-actions"><button class="btn primary" data-hub="timer" id="hub-task-timer-button">开始准备</button><button class="btn secondary" data-hub="answer-phase">直接开始作答</button><button class="btn ghost" data-hub="finish-task">结束本题计时</button></div>${['zh-en','en-zh'].includes(item.type)?'<label class="hub-check"><input id="hub-hide-source" type="checkbox" checked>作答时遮盖原文</label>':''}</div><div class="hub-panel hub-space hub-rubric"><div class="hub-total" id="hub-total" ${total===null?'hidden':''}>${total===null?'':'历史录入分数 '+total+' / 100'}</div>${guest?'<p class="hub-form-note">计时、作答和复盘可直接使用。刷新前可导出；登录后才能保存到学习档案。</p>':'<button class="btn primary" data-hub="save-attempt" id="hub-save-attempt">保存作答与复盘</button>'}<button class="btn secondary" data-hub="attempt-export">导出当前练习</button><span id="hub-save-status" role="status" class="hub-form-note"></span></div>${run&&run.index+1<run.total?`<a class="btn secondary hub-next" href="#run/${run.packetId}/${run.index+1}">下一项任务 →</a>`:''}</aside></div>`;
    this.updateTaskClock();if(typeof OralAudioAnalysis!=='undefined')OralAudioAnalysis.mount(d);
  },
  languageFor(id){return typeof SchoolTracks!=='undefined'?SchoolTracks.language(id):this.schoolById(id)?.defaultLanguageId||null;},
  oralAudioHTML(d){
    const heading='<section class="hub-panel flow-space" aria-labelledby="hub-oral-sound-title"><h3 id="hub-oral-sound-title">声音表现</h3>';
    if(!PublicApp.session.authenticated)return heading+'<p class="hub-form-note">登录后可录音、查看发音与流利度反馈。</p></section>';
    return heading+'<div class="oral-audio-panel"><div class="toolbar"><button type="button" class="btn secondary" data-hub="oral-record" id="hub-record-button">开始录音</button><button type="button" class="btn secondary" data-hub="oral-record-stop" id="hub-record-stop" disabled>结束并上传</button></div><label class="hub-check"><input id="hub-audio-convert" type="checkbox" checked>保留原件并在本机生成 WAV 分析副本（最长 5 分钟）</label><label>上传录音（最多20 MB）<input id="hub-oral-audio" type="file" accept="audio/*,.m4a,.mp3,.wav,.ogg,.webm"></label>'+(d.audioId?'<audio id="hub-oral-player" controls preload="none" src="/api/oral-audio?id='+encodeURIComponent(d.audioId)+'"></audio>':'')+'<button class="text-link" type="button" data-hub="delete-oral-audio" '+(d.audioId?'':'hidden')+'>删除本段录音</button><p id="hub-audio-status" class="hub-form-note" role="status">'+(d.audioId?'录音已关联，可回放。':'录音上传后还需保存作答。')+'</p></div>'+(typeof OralAudioAnalysis!=='undefined'?OralAudioAnalysis.html():'')+'</section>';
  },
  totalScore(ratings){if(!Array.isArray(ratings)||ratings.length!==this.data.rubric.length||ratings.some((n,i)=>n===''||!Number.isInteger(Number(n))||Number(n)<0||Number(n)>this.data.rubric[i].max))return null;return ratings.reduce((a,n)=>a+Number(n),0);},
  timerRemaining(){return this.timer?.running?Math.max(0,(this.timer.until-Date.now())/1000):(this.timer?.remaining||0);},
  pauseTimer(){
    const t=this.timer;if(t?.running){t.remaining=this.timerRemaining();t.elapsed+=(Date.now()-t.lastStart)/1000;t.running=false;t.lastStart=null;this.updateTaskClock();}
    this.pauseWritten();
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
  startTimer(){const t=this.timer;if(!t)return;if(t.running){this.pauseTimer();return;}if(t.phase==='finished'){toast('本题计时已结束；作答和复盘仍可保存。');return;}if(t.phase==='idle')t.phase='prepare';t.running=true;t.lastStart=Date.now();t.until=Date.now()+t.remaining*1000;this.updateTaskClock();},
  answerPhase(){const t=this.timer;this.pauseTimer();t.phase='answer';t.remaining=this.activeTask.answerSeconds;t.running=true;t.lastStart=Date.now();t.until=Date.now()+t.remaining*1000;this.updateTaskClock();},
  tick(){
    const t=this.timer;if(t?.running){if(this.timerRemaining()<=0){const over=Math.max(0,(Date.now()-t.until)/1000);t.elapsed+=(Date.now()-t.lastStart)/1000;if(t.phase==='prepare'){t.phase='answer';t.remaining=Math.max(0,this.activeTask.answerSeconds-over);t.until=Date.now()+t.remaining*1000;t.lastStart=Date.now();toast('准备结束，开始作答。');}else{t.phase='finished';t.remaining=0;t.running=false;t.lastStart=null;toast('本题作答计时结束，可保存要点与复盘。');}}this.updateTaskClock();}
    const w=this.writtenTimer;
    if(w?.running){
      const now=Date.now();
      if(now>=w.until){this.pauseWritten(w.until);toast('专项卷计时结束，请提交核分。');}
      else this.updateWrittenClock();
    }
  },
  updateTaskClock(){
    if(!$('#hub-task-clock')||!this.timer)return;const t=this.timer;
    $('#hub-task-clock').textContent=this.fmt(Math.ceil(this.timerRemaining()));$('#hub-phase').textContent={idle:'尚未开始',prepare:'准备阶段',answer:'作答阶段',finished:'计时结束'}[t.phase];
    $('#hub-task-timer-button').textContent=t.running?'暂停计时':t.phase==='idle'?'开始准备':t.phase==='finished'?'计时已结束':'继续计时';$('#hub-task-timer-button').disabled=t.phase==='finished';
    const panel=$('#hub-source-panel');if(panel)panel.classList.toggle('is-masked',!!t.manuallyMasked||(t.phase==='answer'&&t.hideSource&&['zh-en','en-zh'].includes(this.activeTask.type)&&!t.manuallyRevealed));
  },
  restoreWrittenTimer(){if(!this.writtenTimer||this.writtenTimer.id!==this.packet.id)this.writtenTimer={id:this.packet.id,remaining:this.packet.minutes*60,elapsed:0,running:false};this.updateWrittenClock();},
  updateWrittenClock(){if(!$('#hub-written-clock')||!this.writtenTimer)return;const w=this.writtenTimer;$('#hub-written-clock').textContent=this.fmt(Math.ceil(w.running?Math.min(w.remaining,(w.until-Date.now())/1000):w.remaining));$('#hub-written-timer-button').textContent=w.running?'暂停计时':w.remaining<=0?'计时结束':w.elapsed?'继续计时':'开始计时';$('#hub-written-timer-button').disabled=(w.remaining<=0&&!w.running)||!!this.writtenMeta||!!WrittenAttempt.current(this.packet).pending;},
  async saveAttempt(){
    if(!PublicApp.session.authenticated){toast('访客可导出本次作答；云端保存需要登录。');return;}
    if(this.busy)return;if(this.oralPermissionPending||this.oralRecordingDraft||this.oralUploading){toast('请先结束录音并等待上传完成，再保存练习。');return;}const d=this.draft;if(!d.answer.trim()&&!d.audioId){toast('请填写作答要点或上传录音，再保存练习记录。');return;}
    if(d.ratings.some((n,i)=>n!==''&&(!Number.isInteger(Number(n))||Number(n)<0||Number(n)>this.data.rubric[i].max))){toast('评分须为各项满分范围内的整数。');return;}
    this.pauseTimer();this.busy=true;$('#hub-save-attempt').disabled=true;$('#hub-save-status').textContent='正在保存…';
    const payload={schema:1,targetLanguageId:d.targetLanguageId||null,literatureWorkId:d.literatureWorkId||null,item:d.item,schoolId:d.schoolId,answer:d.answer,answerNeedsReview:!!d.answerNeedsReview,audioFormatIssue:d.audioFormatIssue||null,aiAssessment:d.aiAssessment||undefined,audioId:d.audioId||null,reflection:d.reflection,nextStep:d.nextStep,ratings:[...d.ratings],reviewer:d.reviewer,total:this.totalScore(d.ratings),referenceSeen:d.referenceSeen,elapsedSeconds:this.timer?.elapsed||0,packetId:this.activeRun?.packetId||d.packetId||null,completedAt:new Date().toISOString()};
    try{d.meta=await this.store('oral-attempt',d.schoolId,d.item.title,payload,d.meta);const changed=['answer','answerNeedsReview','audioFormatIssue','audioId','reflection','nextStep','reviewer','referenceSeen','literatureWorkId'].some(k=>(d[k]??(k==='answerNeedsReview'?false:null))!==(payload[k]??null))||JSON.stringify(d.ratings)!==JSON.stringify(payload.ratings);d.dirty=changed;if(!changed)this.clearOralDraft(d);if(this.draft===d&&$('#hub-save-status')){$('#hub-save-status').textContent=changed?'已保存提交时的内容；之后的修改仍为草稿，请再次保存。':'已保存云端，可从“云端档案”重新打开。';$('#hub-draft-state').textContent=changed?'有尚未保存的修改':'✓ 已保存云端';$('#hub-draft-state').className='hub-cloud-state '+(changed?'unsaved':'saved');}toast(changed?'已保存提交时的内容，后续修改请再次保存。':'作答与复盘已保存。');}catch(error){if(this.draft===d&&$('#hub-save-status'))$('#hub-save-status').textContent=error.message;toast('尚未保存成功，当前内容仍保留在页面中。');}finally{this.busy=false;if($('#hub-save-attempt'))$('#hub-save-attempt').disabled=false;}
  },
  async submitWritten(){
    if(this.busy)return;if(!Object.keys(this.answers).length){toast('请先完成至少一道题，再提交核分。');return;}this.pauseTimer();const packet=this.packet,score=HubEngine.grade(packet,this.answers);this.review=true;this.busy=true;
    const payload={schema:1,packet:HubEngine.clone(packet),answers:{...this.answers},...score,elapsedSeconds:WrittenAttempt.elapsed(),referenceSeen:!!this.writtenReferenceSeen,completedAt:new Date().toISOString()};
    const unchanged=()=>this.packet===packet&&JSON.stringify(this.answers)===JSON.stringify(payload.answers);
    try{if(!PublicApp.session.authenticated){toast(`得分 ${score.score}/100，可导出作答。`);return;}const meta=await WrittenAttempt.submit(payload);if(meta&&unchanged())toast(`得分 ${score.score}/100，作答已保存。`);}catch(error){if(unchanged())StudyFlow.mixedSaveError=error.message;toast('核分完成，保存失败，可重试。');}finally{this.busy=false;if(this.packet===packet&&location.hash==='#packet/'+packet.id)this.renderPacket();}
  },
  async renderSaved(){
    const token=++this.routeToken;$('#screen').innerHTML='<div class="loading">正在读取私人云端档案…</div>';
    try{const result=await this.api();if(token!==this.routeToken||currentView!=='saved')return;this.records=result.records;$('#screen').innerHTML=`<div class="page-heading page-heading--split"><div><h1>学习档案</h1><p>训练卷、口试与笔试作答集中保存在当前账户。</p></div><div class="page-actions"><a class="btn primary" href="#studio">新建训练</a><button class="btn secondary" data-hub="import-packet">导入训练卷</button></div></div><div class="archive-toolbar"><div class="hub-filter-bar"><label>学校<select id="hub-saved-school"><option value="all">全部学校</option>${this.schoolOptions('none')}</select></label><label>类型<select id="hub-saved-kind"><option value="all">全部档案</option><option value="packet">生成的训练卷</option><option value="oral-attempt">口试作答与复盘</option><option value="written-attempt">笔试作答与核分</option><option value="legacy-backup">旧版本机记录备份</option></select></label></div><div class="archive-tools"><button class="btn secondary" data-hub="backup-legacy">备份本机旧练习</button><button class="text-link" data-hub="refresh-saved">刷新</button></div></div><div id="hub-saved-results"></div><p class="archive-note">显示最近 ${result.limit} 份档案；旧版三科作答仍保留在本机。</p>`;this.filterSaved();}catch(error){if(token===this.routeToken)this.errorPage(error.message,'学习档案暂时无法打开');}
  },
  filterSaved(){const school=$('#hub-saved-school').value,kind=$('#hub-saved-kind').value;const records=this.records.filter(r=>(school==='all'||school===r.schoolId)&&(kind==='all'||kind===r.kind));const kinds={'packet':'训练卷','oral-attempt':'口试复盘','written-attempt':'笔试作答','legacy-backup':'旧版备份'};$('#hub-saved-results').innerHTML=records.length?`<div class="record-list">${records.map((r,i)=>`<article class="record-row"><span class="record-index">${String(i+1).padStart(2,'0')}</span><span class="hub-record-kind">${kinds[r.kind]||'档案'}</span><div class="record-detail"><h3>${this.e(r.title)}</h3><p>${this.e(this.schoolById(r.schoolId)?.short||'旧版三科')} · ${this.dateText(r.updatedAt,true)} · v${r.revision}</p></div><a class="btn secondary" href="#${r.kind==='packet'?'packet':'attempt'}/${this.e(r.id)}">打开</a></article>`).join('')}</div>`:'<div class="empty-state"><span class="empty-mark">▤</span><h2>还没有训练档案</h2><p>生成一份训练卷，或在口试中保存作答。</p><a class="btn primary" href="#studio">开始组卷</a></div>';},
  attemptContext(id){
    if(!id||$('#screen').querySelector('[data-workspace-kind="attempt"]'))return;
    const context=document.createElement('div');context.dataset.workspaceKind='attempt';context.dataset.workspaceId=id;
    const heading=$('#screen').querySelector('header,.page-heading');if(heading)heading.after(context);else $('#screen').prepend(context);
  },
  async loadAttempt(id){
    const token=++this.routeToken;$('#screen').innerHTML='<div class="loading">正在读取作答与复盘…</div>';
    try{const record=await this.api('?id='+encodeURIComponent(id));if(token!==this.routeToken)return;
      if(typeof StudyFlow!=='undefined'&&StudyFlow.restoreAttempt(record)){this.attemptContext(record.id);return;}
      if(record.kind==='review-attempt'){await MistakeUI.load(record.payload.parentId);MistakeUI.redo=true;MistakeUI.redoAnswers=record.payload.answers;MistakeUI.reviewMeta=record;MistakeUI.renderRecord();const result=$('#mistake-redo-result');if(result)result.textContent='本次复习答对 '+record.payload.correct+'/'+record.payload.total+'，已作答 '+record.payload.answered+' 题；首次报错保留。';this.attemptContext(record.id);return;}
      if(record.kind==='oral-attempt'){this.renderTask(record.payload.item,record.schoolId,null,record);this.attemptContext(record.id);return;}
      if(record.kind==='written-attempt'){this.validatePacket(record.payload.packet);this.packet=record.payload.packet;this.packetMeta={id:this.packet.id,revision:1};this.writtenMeta=record;this.answers=record.payload.answers||{};this.review=true;this.writtenTimer={id:this.packet.id,remaining:Math.max(0,this.packet.minutes*60-record.payload.elapsedSeconds),elapsed:record.payload.elapsedSeconds,running:false};this.saveError='';this.renderPacket();this.attemptContext(record.id);return;}
      if(record.kind==='legacy-backup'){this.loadedLegacy=record;$('#screen').innerHTML=`<a class="back-link" href="#saved">← 返回云端档案</a><div class="page-heading"><h1>旧版三科练习备份</h1><p>${this.dateText(record.createdAt,true)} · ${record.payload.attempts?.length||0} 次提交。此副本保留原有试卷与版本标识。</p></div><button class="btn primary" data-hub="download-legacy">下载原格式 JSON</button><p class="hub-form-note">下载后可在“旧版本机练习”中导入合并，原有记录会保留。</p>`;return;}
      throw Error('此档案不是练习记录');
    }catch(error){if(token===this.routeToken)this.errorPage(error.message);}
  },
  validatePacket(p){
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
  packetMarkdown(){const p=this.packet;let out=`# ${p.title}\n\n${p.schoolName}\n\n${p.note}\n\n`;if(p.kind==='oral')for(const [i,q] of p.items.entries()){out+=`## ${i+1}. ${q.title}\n\n${q.prompt}\n\n${q.text}\n\n出处：${q.source.label}${q.source.url?' '+q.source.url:''}\n\n### 参考\n\n${q.guide.join('\n\n')}\n\n${q.reference}\n\n追问：\n\n${q.followups.join('\n\n')}\n\n`;}else for(const b of p.blocks){if(b.text)out+=`## ${b.title}\n\n${b.source||''}\n\n${b.text}\n\n`;for(const q of b.questions)out+=`${q.id}. ${q.stem}\n\n${q.options.map((x,i)=>'ABCD'[i]+'. '+x).join('\n\n')}\n\n`;}
    if(p.kind==='written'){out+='\n# 参考答案与解析\n\n';for(const b of p.blocks)for(const q of b.questions)out+=`${q.id}. ${q.answer} — ${q.analysis}\n\n`;}
    return out;},
  errorPage(message,title='暂时无法打开'){this.pauseTimer();$('#screen').innerHTML=`<div class="empty-state"><h2>${this.e(title)}</h2><p>${this.e(message)}</p><a class="btn primary" href="#studio">返回组卷工作台</a><button class="btn secondary" data-hub="refresh-saved">重试读取云端档案</button></div>`;},
  change(event){const el=event.target;
    if(['hub-school','hub-mode'].includes(el.id))this.studioFields();if(el.id==='hub-type')this.oralFields();if(el.id==='hub-subject')this.writtenFields();if(el.id==='hub-scope')this.scopeFields();
    if(el.id==='hub-oral-school'){this.school=el.value;$('#hub-oral-type').innerHTML='<option value="all">全部题型</option>'+this.typesFor(this.school).map(t=>`<option value="${t}">${this.e(this.data.types[t])}</option>`).join('');this.filterOral();}
    if(['hub-oral-type','hub-oral-level'].includes(el.id))this.filterOral();if(['hub-saved-school','hub-saved-kind'].includes(el.id))this.filterSaved();
    if(el.id==='hub-oral-audio'){this.uploadOralAudio(el);return;}
    if(el.id==='hub-hide-source'){this.timer.hideSource=el.checked;this.updateTaskClock();}
    if(el.hasAttribute('data-hub-question')){if(this.answers[el.dataset.hubQuestion]===el.value)return;WrittenAttempt.edited();this.answers[el.dataset.hubQuestion]=el.value;StudyFlow.saveDraft();if(typeof ExamWorkspace!=='undefined')ExamWorkspace.updateCard();this.review=false;this.writtenMeta=null;$('#hub-written-progress').textContent=`已答 ${Object.keys(this.answers).length}/${this.packet.count}`;if($('.hub-result'))this.renderPacket();}
    if(el.dataset.hubField&&this.draft){this.draft[el.dataset.hubField]=el.value;this.markDirty();}
  },
  input(event){const el=event.target;if(el.id==='hub-oral-query')this.filterOral();if(el.dataset.hubField&&this.draft){this.draft[el.dataset.hubField]=el.value;this.markDirty();}if(el.hasAttribute('data-hub-rating')&&this.draft){this.draft.ratings[Number(el.dataset.hubRating)]=el.value;this.markDirty();$('#hub-total').textContent=this.totalScore(this.draft.ratings)===null?'未评分':this.totalScore(this.draft.ratings)+' / 100';}},
  markDirty(){if(this.draft.aiAssessment&&(this.draft.answerNeedsReview||this.draft.aiAssessment.answer!==this.draft.answer)){this.draft.aiAssessment=undefined;document.querySelector('.ai-grading-result')?.remove();}this.draft.dirty=true;const review=$('#hub-oral-review');if(review)review.hidden=!this.draft.answerNeedsReview;if(typeof AIGrading!=='undefined')AIGrading.buttons();this.persistOralDraft(this.draft);const state=$('#hub-draft-state');if(state){state.textContent=PublicApp.session.authenticated?'有尚未保存的修改':'访客练习 · 不上传';state.className='hub-cloud-state unsaved';}},
  async click(event){const button=event.target.closest('[data-hub]');if(!button)return;const action=button.dataset.hub;
    if(action==='school-studio'){navigate('studio');return;}if(action==='school-oral'){navigate('oral');return;}
    if(action==='school-session'){try{await this.createPacket(HubEngine.makeOral({hub:this.data,schoolId:this.school,languageId:this.languageFor(this.school)}));}catch(error){toast(error.message);}return;}
    if(action==='random-task'){if(!this.filteredItems?.length){toast('当前筛选没有可抽取的任务。');return;}const q=HubEngine.sample(this.filteredItems,1)[0];location.hash=`task/${this.school}/${q.id}`;return;}
    if(action==='timer')this.startTimer();if(action==='answer-phase')this.answerPhase();if(action==='finish-task'){this.pauseTimer();this.timer.phase='finished';this.timer.remaining=0;this.updateTaskClock();}
    if(action==='toggle-source'){const panel=$('#hub-source-panel');const masked=panel?.classList.contains('is-masked');this.timer.manuallyMasked=!masked;this.timer.manuallyRevealed=masked;this.updateTaskClock();}
    if(action==='delete-oral-audio')await this.deleteOralAudio();
    if(action==='oral-record')await this.startOralRecording();if(action==='oral-record-stop')this.stopOralRecording();
    if(action==='confirm-oral-answer'&&this.draft?.answerNeedsReview){
      this.draft.answerNeedsReview=false;
      this.markDirty();
      $('#hub-answer')?.focus();
    }
    if(action==='save-attempt')await this.saveAttempt();
    if(action==='attempt-export'){if(this.draft)this.download('口试练习_'+this.activeTask.id+'.json',JSON.stringify({format:'yanyuan-oral-attempt-v1',...this.draft,total:this.totalScore(this.draft.ratings)},null,2));}
    if(action==='written-timer'){const w=this.writtenTimer;if(w.running)this.pauseTimer();else if(w.remaining>0&&!this.writtenMeta&&!WrittenAttempt.current(this.packet).pending){w.running=true;w.lastStart=Date.now();w.until=w.lastStart+w.remaining*1000;this.updateWrittenClock();}}
    if(action==='written-submit')await this.submitWritten();if(action==='written-answers'){this.review=!this.review;if(this.review){this.writtenReferenceSeen=true;this.pauseWritten();StudyFlow.saveDraft();}this.renderPacket();}
    if(action==='packet-json')this.download(this.packet.title+'.json',JSON.stringify(this.packetBackup(),null,2));
    if(action==='packet-markdown')this.download(this.packet.title+'.md',this.packetMarkdown(),'text/markdown;charset=utf-8');
    if(action==='print'){this.pauseTimer();window.print();}
    if(action==='retry-packet-save'){button.disabled=true;try{this.packetMeta=await this.store('packet',this.packet.schoolId,this.packet.title,this.packet,this.packetMeta);this.saveError='';this.renderPacket();}catch(error){toast(error.message);button.disabled=false;}}
    if(action==='refresh-saved'){if(currentView!=='saved')navigate('saved');else this.renderSaved();}
    if(action==='import-packet')$('#hub-import-file').click();
    if(action==='backup-legacy'){button.disabled=true;try{const copy=structuredClone(practice);for(const [id,state] of Object.entries(copy.papers)){state.elapsed=elapsed(practice.papers[id]);state.startAt=null;}await this.store('legacy-backup','legacy','旧版三科练习备份',copy,null);toast('旧版练习副本已保存云端。');this.renderSaved();}catch(error){toast(error.message);button.disabled=false;}}
    if(action==='download-legacy')this.download('和知 AI_旧版练习备份.json',JSON.stringify(this.loadedLegacy.payload,null,2));
  },

async startOralRecording(){
    if(this.oralPermissionPending||this.oralRecordingDraft||this.oralUploading)return;
    if(!navigator.mediaDevices?.getUserMedia||typeof MediaRecorder==='undefined'){toast('当前浏览器不支持录音，请上传录音文件。');return;}
    const draft=this.draft,routeToken=this.routeToken;
    this.oralPermissionPending=true;let stream;try{stream=await navigator.mediaDevices.getUserMedia({audio:true});if(this.draft!==draft||this.routeToken!==routeToken||!$('#hub-oral-audio')){stream.getTracks().forEach(t=>t.stop());return;}
      const recorder=new MediaRecorder(stream),chunks=[];this.oralRecorder=recorder;this.oralRecordingDraft=draft;
      recorder.addEventListener('dataavailable',e=>{if(e.data.size)chunks.push(e.data);});
      recorder.addEventListener('stop',async()=>{stream.getTracks().forEach(t=>t.stop());if(this.oralRecordingDraft!==draft)return;this.oralRecorder=null;this.oralRecordingDraft=null;
        if(!chunks.length){toast('录音为空，请重新录制。');return;}
        if(this.draft!==draft||!$('#hub-oral-audio')){toast('页面已切换，录音未上传，请重新录制。');return;}
        const blob=new Blob(chunks,{type:recorder.mimeType||'audio/webm'});try{await this.uploadOralBlob(blob,draft);}catch(e){toast(e.message||'录音上传失败，请重试。');}});
      recorder.start();if($('#hub-record-button'))$('#hub-record-button').disabled=true;if($('#hub-record-stop'))$('#hub-record-stop').disabled=false;toast('正在录音，完成后点击结束。');
    }catch(e){stream?.getTracks().forEach(t=>t.stop());this.oralRecorder=null;this.oralRecordingDraft=null;toast('无法启用麦克风，请检查权限或上传录音。');}finally{this.oralPermissionPending=false;}
  },
stopOralRecording(){if(this.oralRecorder?.state==='recording'){this.oralRecorder.stop();if($('#hub-record-stop'))$('#hub-record-stop').disabled=true;if($('#hub-record-button'))$('#hub-record-button').disabled=false;}},
async uploadOralBlob(file,draft){
    if(file.size>20*1024*1024)throw Error('录音最多20 MB。');
    if(this.oralUploading)throw Error('上一段录音正在上传，请稍候。');this.oralUploading=true;
    try{
      const uploaded=await StudySession.request('/api/oral-audio',{method:'POST',headers:{'Content-Type':file.type||'application/octet-stream'},body:file,credentials:'same-origin'});
      const body=await uploaded.json();
      if(!uploaded.ok)throw Error(body.error||'上传失败');
      let issue=null;
      if(body.analysisCompatible===false){
        const prepared=typeof OralAudioAnalysis==='undefined'?{file}:await OralAudioAnalysis.prepareUpload(file,$('#hub-audio-convert')?.checked===true);
        issue=prepared.issue||'原件已保留，可回放。请启用本机 WAV 转换，或上传 1–300 秒、10 MB 以内的 16 位 PCM WAV。';
        if(prepared.file!==file){
          try{
            const converted=await StudySession.request('/api/oral-audio?id='+encodeURIComponent(body.id),{method:'PUT',body:prepared.file,credentials:'same-origin'});
            issue=converted.ok?null:'WAV 副本未保存，原件已保留，可回放。请重试上传。';
          }catch{issue='WAV 副本未保存，原件已保留，可回放。请重试上传。';}
        }
      }
      if(draft.audioId&&draft.audioId!==body.id){
        draft.answerNeedsReview=!!draft.answer.trim();
        draft.aiAssessment=undefined;
        if(this.draft===draft)document.querySelector('#hub-oral-review ~ .ai-grading-placeholder .ai-grading-result')?.remove();
      }
      draft.audioId=body.id;draft.audioFormatIssue=issue;draft.dirty=true;
      if(this.draft===draft){this.markDirty();let player=$('#hub-oral-player');const input=$('#hub-oral-audio');if(!player&&input){player=document.createElement('audio');player.id='hub-oral-player';player.controls=true;player.preload='none';input.parentNode.insertAdjacentElement('afterend',player);}if(player)player.src='/api/oral-audio?id='+encodeURIComponent(body.id);const remove=$('[data-hub=delete-oral-audio]');if(remove)remove.hidden=false;if($('#hub-audio-status'))$('#hub-audio-status').textContent='录音已上传，请保存练习记录。';toast('录音已上传，请保存练习记录。');if(typeof OralAudioAnalysis!=='undefined')OralAudioAnalysis.mount(draft);}
      else this.persistOralDraft(draft);
    }finally{this.oralUploading=false;}
  },
async uploadOralAudio(input){
    const file=input.files?.[0],draft=this.draft;if(!file||!draft)return;
    if(file.size>20*1024*1024){toast('录音最多20 MB。');input.value='';return;}
    input.disabled=true;if($('#hub-audio-status'))$('#hub-audio-status').textContent='正在上传录音…';
    try{await this.uploadOralBlob(file,draft);}
    catch(e){if(this.draft===draft&&$('#hub-audio-status'))$('#hub-audio-status').textContent=e.message;toast(e.message);}finally{input.disabled=false;input.value='';}
  },
  async deleteOralAudio(){
    const d=this.draft;
    if(!d?.audioId||this.oralRecordingDraft||this.oralUploading||this.busy)return;
    if(!confirm('永久删除本段录音、WAV 副本和语音测评结果？已填入的文字作答会保留。'))return;
    const audioId=d.audioId,button=$('[data-hub=delete-oral-audio]');
    if(button)button.disabled=true;
    try{
      const response=await StudySession.request('/api/oral-audio?id='+encodeURIComponent(audioId),{method:'DELETE',credentials:'same-origin'});
      if(!response.ok)throw Error((await response.json()).error||'删除失败，请重试。');
      if(d.audioId===audioId){
        d.audioId=null;d.audioFormatIssue=null;d.dirty=true;
        if(this.draft===d){
          $('#hub-oral-player')?.remove();if(button)button.hidden=true;
          if($('#hub-audio-status'))$('#hub-audio-status').textContent='录音已删除，文字作答仍保留。';
          this.markDirty();
          if(typeof OralAudioAnalysis!=='undefined')OralAudioAnalysis.mount(d);
        }else this.persistOralDraft(d);
      }
      toast('录音和语音测评结果已删除。');
    }catch(error){toast(error.message);}
    finally{if(button)button.disabled=false;}
  },
  persistOralDraft(d){
    if(!PublicApp.session.authenticated)return;
    const {answer,audioId,answerNeedsReview,audioFormatIssue,reflection,nextStep,ratings,reviewer,referenceSeen}=d;
    if(!StudySession.current())return;
    try{localStorage.setItem(this.oralDraftKey(d),JSON.stringify({answer,audioId,answerNeedsReview,audioFormatIssue,reflection,nextStep,ratings,reviewer,referenceSeen}));}
    catch{toast('本机草稿保存失败，请及时保存或导出。');}
  },
  oralDraftKey(d){return 'yanyuan-oral-draft-v1:'+encodeURIComponent(PublicApp.session.userId||'')+':'+encodeURIComponent(d.key);},
restoreOralDraft(d){if(!PublicApp.session.authenticated)return;try{const v=JSON.parse(localStorage.getItem(this.oralDraftKey(d))||'null');if(!v)return;if(v.audioId===null||typeof v.audioId==='string'&&/^oral-audio-[a-f0-9-]{36}$/.test(v.audioId))d.audioId=v.audioId;for(const k of ['answer','reflection','nextStep'])if(typeof v[k]==='string')d[k]=v[k].slice(0,40000);// Drafts cannot introduce manual scores. Historical saved grades remain read-only.
d.referenceSeen=!!v.referenceSeen;d.answerNeedsReview=v.answerNeedsReview===true;
if('audioFormatIssue' in v)d.audioFormatIssue=typeof v.audioFormatIssue==='string'?v.audioFormatIssue.slice(0,200):null;
if(d.answerNeedsReview)d.aiAssessment=undefined;d.dirty=true;toast('已恢复本设备的口试草稿。');}catch{}},
clearOralDraft(d){try{localStorage.removeItem(this.oralDraftKey(d));}catch{}},
};
