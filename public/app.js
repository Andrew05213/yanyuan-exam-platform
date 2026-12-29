'use strict';
let bank,currentView='library',currentPaper=null,showAnswers=false,wrongOnly=false;
let KEY='yanyuan-v2:guest';
let practice={schema:1,papers:{},attempts:[]};
let storageAvailable=true,practiceStore;
const $=s=>document.querySelector(s);
const escapeHTML=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const allQuestions=p=>p.sections.flatMap(s=>s.blocks.flatMap(b=>b.questions));
const allPapers=()=>[...bank.papers,...(bank.archivedPapers||[])];
const names={'library-center':'统一资料库','task-center':'任务中心',today:'今日学习',reviews:'复习队列',admissions:'保送择校',projects:'研究项目','knowledge-graph':'知识图谱',references:'学术文献','deep-research':'AI 深度研究','research-results':'研究成果','exam-imports':'试卷导入',community:'共享题库',schools:'学校中心',studio:'组卷工作台',oral:'口试训练',saved:'学习档案',mistakes:'错题库',writing:'作文与翻译',library:'三科模拟卷',sources:'原始样卷',blueprint:'题型蓝图',records:'旧版本机记录'};
let toastTimer;
function toast(message){$('#toast').textContent=message;$('#toast').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').classList.remove('show'),3200)}
function persist(snapshot=practice){
  if(!StudySession.current())return false;
  try{
    if(!practiceStore)throw Error('记录尚未打开');
    practiceStore.save(currentPaper&&snapshot.papers[currentPaper.id]?.startAt!=null
      ?FixedAttempts.snapshot(snapshot,allPapers()):snapshot);
    storageAvailable=true;return true;
  }catch{
    storageAvailable=false;toast(practiceStore?.warning||'当前浏览器无法保存，请导出练习记录备份。');return false;
  }
}
function getState(id){
  return practice.papers[id]??=FixedAttempts.empty(allPapers().find(p=>p.id===id))
}
function pauseAll(){
  if(!practiceStore)return;
  for(const p of allPapers()){
    const state=practice.papers[p.id];
    if(state)FixedAttempts.pause(state,p);
  }
  persist()
}
function cleanBackup(raw){return FixedAttempts.normalize(raw,allPapers())}
function fixedSaveNotice(){
  const el=$('#fixed-storage')
  if(!el)return
  const message=storageAvailable?'保存在本机 · 可导出备份':practiceStore?.warning||'仅此页可用，请先导出备份。'
  if(el.textContent!==message)el.textContent=message
  el.classList.toggle('flow-warning',!storageAvailable)
}
function tickFixedPaper(){
  if(!currentPaper||!StudySession.current()||FixedWorkspace.readonly())return;
  const state=getState(currentPaper.id)
  if(state.startAt==null)return
  const value=FixedAttempts.elapsed(state)
  if(value>=FixedAttempts.seconds(currentPaper)){
    FixedAttempts.pause(state,currentPaper)
    persist()
    toast(currentPaper.duration+' 分钟计时结束，可提交核对。')
  }else if(Math.floor(value)%5===0)persist()
  updateLive()
}
function initializePractice(){
  try{
    practiceStore=PracticeStorage.open(localStorage,KEY,cleanBackup);
    if(practiceStore.value)practice=practiceStore.value;
    if(practiceStore.warning){storageAvailable=false;toast(practiceStore.warning);}
  }catch{storageAvailable=false;}

}
function init(){
  document.querySelectorAll('[data-view]').forEach(b=>b.addEventListener('click',()=>navigate(b.dataset.view)));
  $('#screen').addEventListener('click',handleAction);
  $('#screen').addEventListener('change',e=>{
    const input=e.target;if(input.matches('input[data-question]'))answer(input.dataset.question,input.value);
    if(input.id==='wrong-only'){wrongOnly=input.checked;renderPaper();$('#wrong-only')?.focus({preventScroll:true})}
  });
  $('#import-file').addEventListener('change',importBackup);
  window.addEventListener('hashchange',route);
  window.addEventListener('pagehide',pauseAll);
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden&&currentPaper&&!FixedWorkspace.readonly()){
      const state=getState(currentPaper.id)
      if(state.startAt!=null){FixedAttempts.pause(state,currentPaper);persist();updateLive()}
    }
  });
  setInterval(tickFixedPaper,1000);
  if(typeof WorkTabs!=='undefined')WorkTabs.init();
  route();
}
function route(){openStudyDestination(location.hash||'#today',false)}
function navigate(view,setHash=true){openStudyDestination('#'+view,setHash)}

function renderSectionNavigation(view){
  const groups=[
    ['招生与择校','ejiri','骏州江尻',56988,[['admissions','保送信息与择校'],['schools','学校中心']]],
    ['笔试工作区','ejiri','骏州江尻',56988,[['studio','组卷与题库'],['exam-imports','试卷导入'],['community','共享题库'],['library','模拟卷'],['standards','考试标准'],['sources','原始样卷'],['blueprint','题型蓝图']]],
    ['专项训练','ejiri','骏州江尻',56988,[['oral','口试训练'],['writing','作文与翻译'],['mistakes','错题复习']]],
    ['研究工作台','bridge','河景与桥',54349,[['projects','研究项目'],['references','学术文献'],['deep-research','AI 深度研究'],['research-results','研究成果'],['/reading-notes','研究笔记']]],
    ['我的资料','bridge','河景与桥',54349,[['library-center','统一资料库'],['saved','学习档案'],['knowledge-graph','知识图谱'],['task-center','任务中心'],['report','学习报告'],['feedback','质量反馈'],['records','旧版练习']]]
  ];
  const header=document.querySelector('#workspace-section');
  if(!header)return;
  const group=groups.find(([, , , ,items])=>items.some(([id])=>id===view));
  header.hidden=!group;
  if(!group)return;
  const [title,art,work,objectId,items]=group;
  if(header.dataset.section!==title){
    header.dataset.section=title;
    header.dataset.art=art;
    header.querySelector('h2').textContent=title;
    const credit=header.querySelector('.ukiyo-credit a');
    credit.href='https://www.metmuseum.org/art/collection/search/'+objectId;
    credit.textContent='葛饰北斋《'+work+'》 · 大都会艺术博物馆藏';
    const nav=header.querySelector('nav');
    nav.replaceChildren();
    for(const [id,label] of items){
      const link=document.createElement('a');
      link.href=id.startsWith('/')?id:'#'+id;
      link.dataset.sectionView=id;
      link.textContent=label;
      nav.append(link);
    }
  }
  for(const link of header.querySelectorAll('[data-section-view]')){
    if(link.dataset.sectionView===view)link.setAttribute('aria-current','page');
    else link.removeAttribute('aria-current');
  }
  // Bring the active item into its own horizontal rail without moving the page.
  const nav=header.querySelector('nav');
  const active=nav.querySelector('[aria-current=page]');
  if(active && nav.scrollWidth>nav.clientWidth){
    const left=active.offsetLeft-nav.firstElementChild.offsetLeft;
    nav.scrollLeft=Math.max(0,left-(nav.clientWidth-active.offsetWidth)/2);
  }
}
function paperCard(p,index){
  const cls=p.subject==='数学'?'math':p.subject==='英语'?'english':'chinese';
  const answered=Object.keys(practice.papers[p.id]?.answers||{}).length;
  return `<article class="paper-card ${cls}"><span class="paper-number">${String(index+1).padStart(2,'0')}</span><div class="paper-card-head"><span class="card-eyebrow">${escapeHTML(p.en)}</span><span class="version-pill">v${escapeHTML(p.version)}</span></div><div class="paper-card-body"><h2>${escapeHTML(p.subject)}<span>模拟卷 A</span></h2><p class="card-subtitle">${escapeHTML(p.subtitle)}</p><div class="card-metrics"><span><b>${p.count}</b> 题</span><span><b>100</b> 分</span><span><b>${p.duration}</b> 分钟</span>${answered?`<span class="is-progress">已答 ${answered} 题</span>`:''}</div></div><div class="card-actions"><button class="btn primary" data-open="${escapeHTML(p.id)}">${answered?'继续作答':'开始作答'}</button>${p.studentPdf?`<a class="btn secondary" href="${escapeHTML(p.studentPdf)}" download>下载 PDF</a>`:`<a class="btn secondary" href="sources/chinese-literary-reference.docx" download>参考卷与解析</a>`}</div></article>`;
}
function renderLibrary(){
  $('#screen').innerHTML=`<div class="page-heading page-heading--split"><div><h1>三科模拟卷</h1><p>按 100 分、60 分钟完成自测；每题附参考答案与解析。</p></div><div class="page-actions"><a class="btn secondary" href="downloads/all-student.pdf" download>三科学生卷</a><a class="btn secondary" href="downloads/all-answers.pdf" download>答案解析</a></div></div><div class="library-strip"><span><strong>03</strong>科目</span><span><strong>95</strong>题</span><span><strong>100</strong>分 / 科</span><span><strong>60</strong>分钟 / 科</span><button class="link-button" data-action="blueprint">查看题型蓝图</button></div><div class="paper-grid">${bank.papers.map(paperCard).join('')}</div><div class="below-grid"><article class="info-card"><span class="info-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M7 9V4h10v5M6 18H4v-6h16v6h-2M8 14h8v7H8z"/></svg></span><div><h3>整套打印</h3><p>学生卷与答案解析独立成册，便于限时完成后集中订正。</p><a class="text-link" href="downloads/all-student.pdf" download>下载旧版三科学生卷</a><a class="text-link" href="downloads/all-answers.pdf" download>下载旧版答案解析</a></div></article><article class="info-card"><span class="info-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 5h6v6H4zM14 5h6v6h-6zM4 15h6v4H4zM14 15h6v4h-6z"/></svg></span><div><h3>原始依据</h3><p>上传样卷与题型结构均保留版本记录，可随时回溯。</p><a class="text-link" href="#sources">查看原始样卷</a><a class="text-link" href="#blueprint">查看题型蓝图</a></div></article></div><details class="help-note"><summary>版本与记录说明</summary><p>语文默认使用文学素养提升版，采用一篇中国、一篇外国作家的真实节选；题型依据上传的“笔试预测题”，难度尚未经实测等值。</p><p>在线练习记录保存在本浏览器，可随时导出备份。</p></details>`;
}
function renderSources(){
  $('#screen').innerHTML=`<div class="page-heading"><h1>原始样卷</h1><p>保留上传文件原貌，仿编与题型设置都可回溯。</p></div><div class="notice">${bank.sourceNote}</div><div class="source-list">${bank.sources.map((s,i)=>`<article class="source-row"><span class="source-index">${String(i+1).padStart(2,'0')}</span><div class="source-copy"><div class="file-meta">${escapeHTML(s.subject)} · ${escapeHTML(s.format)}</div><h2>${escapeHTML(s.title)}</h2><p>${escapeHTML(s.description)}</p></div><a class="btn secondary" href="${escapeHTML(s.path)}" target="_blank" rel="noopener">打开资料</a></article>`).join('')}</div><div class="archive-note">语文拼接版只调整浏览顺序，不改写、不推测缺失的原文；英语原文件中的手写选项及批注不作为新编卷的答案。</div>`;
}
function renderBlueprint(){
  $('#screen').innerHTML=`<div class="page-heading"><h1>题型蓝图</h1><p>三科均按上传样卷保留 100 分、60 分钟与全选择题形式，本版共 95 题。</p></div><div class="blueprint-grid">${bank.blueprint.map((b,i)=>`<article class="blueprint-card"><div class="blueprint-head"><span class="paper-number">${String(i+1).padStart(2,'0')}</span><h2>${escapeHTML(b.subject)}</h2></div><dl><div><dt>上传样卷</dt><dd>${escapeHTML(b.original)}</dd></div><div><dt>模拟卷 A</dt><dd>${escapeHTML(b.mock)}</dd></div><div><dt>重点能力</dt><dd>${escapeHTML(b.focus)}</dd></div><div><dt>难度处理</dt><dd>${escapeHTML(b.difficulty)}</dd></div></dl></article>`).join('')}</div><div class="notice">${escapeHTML(bank.calibration)}</div><details class="help-note"><summary>选材与核对来源</summary><p>语文现代文选自鲁迅《在酒楼上》与芥川龙之介《鼻子》（鲁迅旧译），均据公有领域版本整理；英文材料为命题原创，古文及古诗保留原有出处。</p>${bank.papers.flatMap(p=>p.sources||[]).map(s=>`<p><a class="text-link" href="${escapeHTML(s.url)}" target="_blank" rel="noopener">${escapeHTML(s.title)}</a></p>`).join('')}</details>`;
}
function renderRecords(){FixedWorkspace.records()}
function openPaper(id,question){
  navigate('paper/'+id+(question?'/q/'+question:''))
}
function renderPaper(){FixedWorkspace.render()}
function formatDuration(seconds){const m=Math.floor(seconds/60),s=Math.floor(seconds%60);return String(m).padStart(2,'0')+':'+String(s).padStart(2,'0')}
function updateLive(){
  if(!currentPaper)return;const s=getState(currentPaper.id),rem=Math.ceil(Math.max(0,FixedAttempts.seconds(currentPaper)-FixedAttempts.elapsed(s)));fixedSaveNotice();
  if($('#timer')){$('#timer').textContent=formatDuration(rem);$('#timer').classList.toggle('ended',rem===0)}
  if($('#timer-button')){
    $('#timer-button').disabled=!!s.submitted||rem===0
    $('#timer-button').textContent=s.submitted?'本次已交卷':rem===0?'计时已结束':s.startAt!=null?'暂停计时':s.elapsed?'继续计时':'开始计时'
  }
  const n=Object.keys(s.answers).length,N=currentPaper.count;
  if($('#progress-label'))$('#progress-label').textContent=`已答 ${n}/${N}`;
  if($('#progress-percent'))$('#progress-percent').textContent=Math.round(n/N*100)+'%';
  if($('#progress-fill'))$('#progress-fill').style.width=n/N*100+'%';
}
function answer(id,letter){
  if(!currentPaper||!StudySession.current()||FixedWorkspace.readonly())return
  const s=getState(currentPaper.id),submitted=!!s.submitted
  if(!FixedAttempts.edit(s,id,letter))return
  if(submitted)toast('已保留上次提交，修改后的答案会记为新一次练习。')
  persist();updateLive();
  FixedWorkspace.changed(id)
}
function submit(){
  if(!currentPaper||!StudySession.current())return
  const p=currentPaper,s=getState(p.id),qs=allQuestions(p);if(!Object.keys(s.answers).length){toast('请先完成至少一道题，再提交计分。');return}
  let result;
  try{result=FixedAttempts.submit(practice,p,qs)}catch(error){toast(error.message);return}
  const saved=persist()
  showAnswers=true;renderPaper();window.scrollTo({top:0,behavior:'instant'});
  if(saved)toast(`得分 ${result.score}/100，未答 ${qs.length-result.answered} 题。`)
}
async function reset(){
  const dialog=$('#confirm-dialog')
  if(!currentPaper||dialog.open||!StudySession.current())return
  const paper=currentPaper,token=Hub.routeToken,state=getState(paper.id)
  dialog.returnValue=''
  dialog.showModal();
  const result=await new Promise(resolve=>dialog.addEventListener('close',()=>resolve(dialog.returnValue),{once:true}));
  if(result!=='confirm'||currentPaper!==paper||token!==Hub.routeToken||!StudySession.current()||getState(paper.id)!==state)return;
  const next={...practice,papers:{...practice.papers,[paper.id]:FixedAttempts.empty(paper)}}
  if(!persist(next)){fixedSaveNotice();return}
  practice=next;showAnswers=false;wrongOnly=false;renderPaper();window.scrollTo({top:0,behavior:'instant'})
}
function exportOriginal(){
  if(!StudySession.current()||!practiceStore?.warning||practiceStore.raw===null)return;
  const url=URL.createObjectURL(new Blob([practiceStore.raw],{type:'application/json'}));
  const link=document.createElement('a');
  link.href=url;link.download='和知-练习记录原件.json';link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function exportBackup(){
  // Save the actual elapsed time, never the live timestamp that would keep running on another device.
  const copy=FixedAttempts.snapshot(practice,allPapers())
  const blob=new Blob([JSON.stringify(copy,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='和知 AI_练习记录_'+new Date().toISOString().slice(0,10)+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);toast('已导出当前选项、用时与提交记录。');
}
async function importBackup(e){
  const file=e.target.files[0];if(!file)return;
  try{
    if(file.size>5*1024*1024)throw Error('文件过大');
    const incoming=PracticeStorage.decode(await file.text(),cleanBackup);
    if(!StudySession.current())return;
    if(practiceStore?.warning){toast(practiceStore.warning);return;}
    pauseAll();
    if(!storageAvailable)return;
    const next=FixedAttempts.merge(practice,incoming,allPapers())
    if(!persist(next)){if(currentPaper)fixedSaveNotice();return}
    practice=next;
    if(currentPaper&&!FixedWorkspace.readonly())renderPaper();else if(currentView==='records')renderRecords()
    toast('已合并备份，当前已有的选项与记录保留。')
  }catch(err){toast('导入未完成。'+(err.message||'请核对备份格式。')+' 原记录已保留。')}finally{e.target.value=''}
}
function findPracticeSearchHits(value){
  const query=value.trim().toLocaleLowerCase();
  if(!query||!bank)return [];
  const hits=[];
  for(const p of bank.papers){
    if((p.title+' '+p.subtitle+' '+p.en).toLocaleLowerCase().includes(query))hits.push({paper:p.id,title:p.title,description:p.subtitle});
    for(const q of allQuestions(p))if((q.tag+' '+q.stem+' '+q.options.join(' ')).toLocaleLowerCase().includes(query))hits.push({paper:p.id,question:q.id,title:p.subject+' · 第 '+q.id+' 题 · '+q.tag,description:q.stem.replace(/\$/g,'').slice(0,90)});
  }
  if(typeof Hub!=='undefined'&&Hub.data){
    for(const s of Hub.data.schools)if((s.name+s.short+s.track+s.region).toLocaleLowerCase().includes(query))hits.push({href:'#school/'+s.id,title:s.name+' · '+s.track,description:s.focus.join(' / ')});
    for(const q of Hub.data.oralItems){
      if(hits.length>=9)break;
      if(!(q.title+' '+q.prompt+' '+Hub.data.types[q.type]).toLocaleLowerCase().includes(query))continue;
      const selected=Hub.schoolById(Hub.school);
      const school=[selected,...Hub.data.schools].find(s=>s&&HubEngine.oralPool(Hub.data,s.id,Hub.languageFor(s.id)).some(item=>item.id===q.id));
      if(school)hits.push({href:'#task/'+school.id+'/'+q.id,title:Hub.data.types[q.type]+' · '+q.title,description:school.short+' · '+q.prompt.slice(0,90)});
    }
  }
  return hits.slice(0,9);
}
function openPracticeSearchHit(hit){
  if(hit.href){location.hash=hit.href;return;}
  openPaper(hit.paper,hit.question);
}
function handleAction(e){
  const open=e.target.closest('[data-open]');if(open){openPaper(open.dataset.open);return}
  const record=e.target.closest('[data-fixed-record]')
  if(record)return FixedWorkspace.openOld(Number(record.dataset.fixedRecord))
  const next=e.target.closest('[data-fixed-more]')
  if(next)return FixedWorkspace.records(Number(next.dataset.fixedMore))
  const control=e.target.closest('[data-fixed],[data-jump]')
  if(control&&currentPaper)return FixedWorkspace.action(control.dataset.fixed||'jump',control)
  const b=e.target.closest('[data-action]');if(!b)return;const action=b.dataset.action;
  if(names[action]){navigate(action);return}
  if(currentPaper&&FixedWorkspace.readonly()&&['timer','reset'].includes(action))return
  if(action==='timer'&&currentPaper){
    const s=getState(currentPaper.id)
    if(s.submitted){toast('本次作答已经提交。重新作答后可开始新的计时。');return}
    if(s.startAt!=null)FixedAttempts.pause(s,currentPaper)
    else if(s.elapsed<FixedAttempts.seconds(currentPaper))s.startAt=Date.now()
    else{toast('计时已结束。重新作答可重置计时。');return}
    persist();updateLive()
  }
  if(currentPaper&&['answers','submit'].includes(action))return FixedWorkspace.action(action,b)
  if(action==='reset')reset();if(action==='export')exportBackup();if(action==='export-raw')exportOriginal();if(action==='import')$('#import-file').click();
}
function setBreadcrumb(view,title){
  $('#screen').dataset.workspaceView=view;
  renderSectionNavigation(view==='saved'&&['report','feedback'].includes(currentView)?currentView:view);
  if(typeof WorkspaceShell!=='undefined')WorkspaceShell.update(view,title);
  const parent=names[view]||title;
  $('#breadcrumb').innerHTML='<a href="#schools">备考空间</a><i aria-hidden="true">/</i>'+(title!==parent?'<a href="#'+escapeHTML(view)+'">'+escapeHTML(parent)+'</a><i aria-hidden="true">/</i>':'')+'<span aria-current="page">'+escapeHTML(title)+'</span>';
}
function setupNavigation(){
  const toggle=$('#nav-toggle'),close=$('#nav-close'),nav=$('#primary-nav'),backdrop=$('#nav-backdrop');
  if(!toggle||!nav||!backdrop)return;
  const media=window.matchMedia('(max-width: 900px)');
  const resources=$('#resource-nav'),resourceSummary=resources?.querySelector('summary');
  let open=false,opener=toggle;
  const dock=$('#dock-menu');
  const render=()=>{
    const mobile=media.matches;
    nav.classList.toggle('is-open',mobile&&open);
    nav.inert=mobile&&!open;
    if(mobile)nav.setAttribute('aria-hidden',String(!open));else nav.removeAttribute('aria-hidden');
    toggle.setAttribute('aria-expanded',String(mobile&&open));
    toggle.setAttribute('aria-label',mobile&&open?'关闭导航':'打开导航');
    backdrop.hidden=!(mobile&&open);
    document.body.classList.toggle('nav-open',mobile&&open);
    if(dock)dock.setAttribute('aria-expanded',String(mobile&&open));
    const workspace=$('.workspace'),mobileDock=$('.academic-mobile-dock'),topbar=$('.topbar');
    if(workspace)workspace.inert=mobile&&open;
    if(mobileDock)mobileDock.inert=mobile&&open;
    if(topbar)topbar.inert=mobile&&open;
    if(typeof WorkspaceShell!=='undefined')WorkspaceShell.resize();
  };
  const setOpen=(value,restoreFocus=true)=>{
    open=value;if(resources)resources.open=!!(value&&resources.querySelector('[aria-current="page"]'));render();
    if(open)requestAnimationFrame(()=>(nav.querySelector('[data-view][aria-current="page"]')||nav.querySelector('.nav-item'))?.focus());
    else if(restoreFocus)(opener?.isConnected&&opener.getClientRects().length?opener:toggle).focus();
  };
  toggle.addEventListener('click',()=>{opener=toggle;setOpen(!open);});
  dock?.addEventListener('click',()=>{opener=dock;setOpen(!open);});
  close?.addEventListener('click',()=>setOpen(false));
  backdrop.addEventListener('click',()=>setOpen(false,false));
  nav.addEventListener('click',event=>{if(!event.target.closest('[data-view],a.nav-item'))return;if(media.matches){setOpen(false,false);$('#screen')?.focus({preventScroll:true});}else if(resources?.open){const nested=resources.contains(event.target);resources.open=false;if(nested)resourceSummary?.focus();}});
  document.addEventListener('click',event=>{if(resources&&!resources.contains(event.target)&&!toggle.contains(event.target))resources.open=false;});
  document.addEventListener('focusin',event=>{if(resources&&!resources.contains(event.target))resources.open=false;});
  document.addEventListener('keydown',event=>{if(document.querySelector('dialog[open]'))return;if(event.key==='Tab'&&open&&media.matches){const focusables=[...nav.querySelectorAll('button,a[href],summary')].filter(el=>!el.disabled&&el.getClientRects().length);const first=focusables[0],last=focusables.at(-1);if(first&&last&&((event.shiftKey&&document.activeElement===first)||(!event.shiftKey&&document.activeElement===last)||!nav.contains(document.activeElement))){event.preventDefault();(event.shiftKey?last:first).focus();}return;}if(event.key!=='Escape')return;if(resources?.open){resources.open=false;resourceSummary?.focus();event.preventDefault();}else if(open)setOpen(false);});
  const onMediaChange=()=>{open=false;if(resources)resources.open=false;render();};
  if(media.addEventListener)media.addEventListener('change',onMediaChange);
  else if(media.addListener)media.addListener(onMediaChange);
  if(typeof WorkspaceShell!=='undefined')WorkspaceShell.init(media);
  render();
}
async function boot(){
  try{
    const openingOwner=StudySession.markerValue()
    const files={
      bank:'bank.json?v=04a605b58eb3',
      schools:'schools.json?v=c524aa91bbc7',
      workflows:'workflows.json?v=2533e11abcd5',
      difficulty:'difficulty.json?v=5081773c4661',
      standards:'exam-standards.json?v=c9fc7f8bf5ac'
    }
    const initial=StudyRoutes.resolve(location.hash,{authenticated:true})
    const session=await StudyResources.prepare(files,initial.data)
    StudySession.bind(session,openingOwner)
    if(!StudySession.current())return
    Hub.init()
    StudyFlow.init()
    TierStudio.init()
    await PublicApp.init(session)
    if(!StudySession.current())return
    OfflineWorkspace.init(PublicApp.session)
    SchoolTracks.init()
    QualityUI.init()
    AIGrading.init()
    OralAudioAnalysis.init()
    StudyResources.install({
      bank(value){
        if(!Array.isArray(value.papers)||!value.papers.length)throw Error('模拟卷不完整')
        bank=value
        initializePractice()
      },
      schools(value){
        if(!Array.isArray(value.schools)||!Array.isArray(value.oralItems))throw Error('学校资料不完整')
        Hub.data=value
      },
      workflows(value){
        if(!value.profiles||!value.writings||!value.translations)throw Error('题型配置不完整')
        StudyFlow.data=value
      },
      difficulty(value){
        if(!value.sections||!Array.isArray(value.items))throw Error('分档题库不完整')
        TierStudio.data=value
        AIStudio.data=value
        PublicApp.baseItems=value.items.slice()
      },
      standards(standards){ExamStandards.init(standards)},
      async catalog(){await PublicApp.loadCatalog()}
    })
    init()
    document.querySelectorAll('.topbar').forEach(el=>el.inert=false)
    setupNavigation()
  }catch(e){
    if(!$('#screen'))return
    document.querySelectorAll('.topbar').forEach(el=>el.inert=false)
    setupNavigation()
    $('#screen').innerHTML='<div class="empty-state" role="alert"><span class="empty-mark">!</span><h2>无法确认工作区状态</h2><p>账户与私人资料尚未打开。请检查连接并重新载入。</p><a class="btn primary" href="">刷新页面</a></div>'
  }
}
boot();
