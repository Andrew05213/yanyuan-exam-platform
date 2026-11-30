'use strict';
// Only render account-scoped summaries. Note bodies, archives and draft contents stay in their own views.
const Today={
 controller:null,
 serial:0,
 leave(){
  if(typeof StudyPlanner!=='undefined')StudyPlanner.leave();
  this.serial++;
  this.controller?.abort();
  this.controller=null;
 },
 render(){
  this.leave();
  const serial=this.serial,controller=new AbortController();
  this.controller=controller;
  const screen=document.querySelector('#screen');
  screen.innerHTML=`
   <div class="today-home">
    <header class="today-heading">
     <div><h1>今日学习</h1><p>查看学习计划，继续训练或研习。</p></div>
    </header>
    <section class="shell-home-actions" aria-label="常用学习操作">
     <a href="#saved" id="today-continue"><strong>继续练习</strong><span>查看已保存的训练卷</span></a>
     <a href="#studio"><strong>组卷与 AI 出题</strong><span>选择题型与难度</span></a>
     <a href="#mistakes"><strong>错题复习</strong><span>订正与重做</span></a>
    </section>
    <div class="academic-home-grid">
     <section id="today-personal" class="today-personal"><p class="today-loading" role="status">正在读取学习记录…</p></section>
     <aside class="academic-home-aside" aria-label="学习与研习导航">
      <section class="academic-library-card">
       <h2>备考</h2>
       <a href="#schools">学校中心 <span aria-hidden="true">→</span></a>
       <a href="#oral">口试训练 <span aria-hidden="true">→</span></a>
       <a href="#writing">作文与翻译 <span aria-hidden="true">→</span></a>
       <a href="#admissions">保送择校 <span aria-hidden="true">→</span></a>
      </section>
      <section class="academic-library-card">
       <h2>学术研习</h2>
       <a href="/literature#reader">文学研习工作台 <span aria-hidden="true">→</span></a>
       <a href="/reading-notes">研究与读书笔记 <span aria-hidden="true">→</span></a>
       <a href="#knowledge-graph">知识图谱 <span aria-hidden="true">→</span></a>
       <a href="/literature#community">研究社区与 AI 助手 <span aria-hidden="true">→</span></a>
      </section>
     </aside>
    </div>
   </div>`;
  const target=screen.querySelector('#today-personal');
  if(!PublicApp.session.authenticated){
   const action=screen.querySelector('#today-continue');
   action.href='#library';
   action.querySelector('strong').textContent='开始练习';
   action.querySelector('span').textContent='打开三科模拟卷';
   target.innerHTML='<section class="today-panel today-signed-out"><h2>个人学习记录</h2><p>登录后可查看学习计划、到期笔记与最近训练。</p>'+PublicApp.loginLink('登录')+'</section>';
   return;
  }
  const current=()=>serial===this.serial&&!controller.signal.aborted&&currentView==='today'&&target.isConnected;
  fetch('/api/today',{credentials:'same-origin',cache:'no-store',signal:controller.signal})
   .then(response=>{if(!response.ok)throw Error();return response.json();})
   .then(data=>{
    if(!current())return;
    target.innerHTML='<section id="study-planner-root" aria-label="个性化学习计划"></section>'+this.summary(data);
    if(typeof StudyPlanner!=='undefined')StudyPlanner.mount(target.querySelector('#study-planner-root'),data.today);
    const draft=StudyFlow.latestDraft(data.latestPacket);
    if(draft){
     const action=screen.querySelector('#today-continue');
     action.href=StudyFlow.recordLink({id:draft.id,kind:'packet'});
     action.querySelector('span').textContent=[draft.title,'本机草稿 · 已答 '+draft.answered+(Number.isSafeInteger(draft.count)?'/'+draft.count:'')+' 题'].filter(Boolean).join(' · ');
    }else if(data.latestPacket?.id){
     const action=screen.querySelector('#today-continue');
     action.href=StudyFlow.recordLink(data.latestPacket);
     action.querySelector('span').textContent=data.latestPacket.title;
    }
   }).catch(()=>{
    if(!current())return;
    target.innerHTML='<div class="today-panel"><h2>学习记录暂不可用</h2><button type="button" id="today-retry" class="btn secondary">重试</button></div>';
    target.querySelector('#today-retry').addEventListener('click',()=>this.render());
   });
 },
 summary(data){
  const e=escapeHTML;
  const num=n=>Number.isSafeInteger(n)&&n>=0?String(n):'—';
  const date=value=>typeof value==='string'?e(value.slice(0,10)):'';
  const noteLink=note=>`<a class="today-record" href="/reading-notes#note/${encodeURIComponent(note.id)}"><strong>${e(note.title)}</strong><small>${date(note.reviewOn||note.updatedAt)}</small></a>`;
  const kinds=StudyFlow.kindNames();
  const records=data.recentRecords.map(record=>`<a class="today-record" href="${e(record.id?StudyFlow.recordLink(record):'#saved')}"><strong>${e(record.title)}</strong><small>${e(kinds[record.kind]||'学习档案')} · ${date(record.updatedAt)}</small></a>`).join('');
  const metrics=[['到期笔记',data.dueCount,'/literature#review'],['累计错题组',data.errorSets,'#mistakes'],['今日更新笔记',data.notesUpdatedToday,'/reading-notes'],['今日更新档案',data.recordsUpdatedToday,'#saved']];
  return `
   <section class="today-panel today-overview" aria-label="学习记录概览">
    <div class="today-panel-head"><h2>学习记录</h2><span>${date(data.today)} · 北京时间</span></div>
    <div class="today-metrics">${metrics.map(([label,value,href])=>`<a href="${href}"><strong>${num(value)}</strong><span>${label}</span></a>`).join('')}</div>
   </section>
   <div class="today-columns">
    <article class="today-panel">
     <div class="today-panel-head"><h3>到期复习</h3><a href="/literature#review">全部复习</a></div>
     ${data.due.length?data.due.map(noteLink).join(''):'<p>暂无到期笔记。</p>'}
     ${data.dueCount>data.due.length?'<p>其余到期笔记可在全部复习中查看。</p>':''}
    </article>
    <article class="today-panel">
     <div class="today-panel-head"><h3>最近笔记</h3><a href="/reading-notes">笔记库</a></div>
     ${data.recentNotes.length?data.recentNotes.map(noteLink).join(''):'<p>暂无已保存的正文笔记。</p>'}
    </article>
    <article class="today-panel">
     <div class="today-panel-head"><h3>最近学习档案</h3><a href="#saved">全部档案</a></div>
     ${records||'<p>暂无已保存的学习档案。</p>'}
    </article>
   </div>`;
 }
};
