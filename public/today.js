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
    <div class="dashboard-opening">
     <header class="dashboard-hero">
      <h1>以知识为桥，<br>通往更广阔的世界</h1>
      <p>保送训练 · 文学研习 · 学术研究</p>
      <button class="dashboard-search" type="button" data-global-search-open aria-haspopup="dialog">
       <span>搜索作品、题目、笔记或学校</span><span aria-hidden="true">→</span>
      </button>
     </header>
     <section class="dashboard-card dashboard-graph" aria-labelledby="dashboard-graph-title">
      <h2 id="dashboard-graph-title"><a href="#knowledge-graph">知识图谱 <span aria-hidden="true">→</span></a></h2>
      <div class="dashboard-orbit">
       <a class="dashboard-orbit-center" href="/literature?language=ja#library">日本文学</a>
       <a href="/literature?language=ja#history">文学脉络</a>
       <a href="/literature?language=ja#reader">作品研习</a>
       <a href="/literature#interview">面试练习</a>
       <a href="#references">学术文献</a>
      </div>
     </section>
    </div>
    <p class="ukiyo-credit">页面画作：葛饰北斋《神奈川冲浪里》 · <a href="https://www.metmuseum.org/art/collection/search/45434" target="_blank" rel="noopener noreferrer">大都会艺术博物馆藏</a></p>
    <section class="dashboard-explore" aria-labelledby="dashboard-explore-title">
     <h2 id="dashboard-explore-title">学科探索</h2>
     <div class="dashboard-disciplines">
      <a class="dashboard-literature" href="/literature">世界文学</a>
      <a class="dashboard-japan" href="/literature?language=ja#library">日本文学</a>
      <a href="#paper/chinese-a-literary">语文</a>
      <a href="#paper/math-a">数学</a>
      <a href="#paper/english-a">英语</a>
      <a href="#schools">学校专区</a>
     </div>
    </section>
    <section class="shell-home-actions dashboard-actions" aria-label="学习与训练">
     <article class="dashboard-card dashboard-recommendation">
      <h2>今日推荐</h2>
      <a class="dashboard-feature" href="/literature?language=ja#history">
       <span class="dashboard-feature-image" aria-hidden="true"></span>
       <span><strong>日本文学脉络</strong><span>从时代与作品进入研习</span></span>
      </a>
     </article>
     <article class="dashboard-card">
      <h2>继续学习</h2>
      <a href="#saved" id="today-continue"><strong>继续练习</strong><span>查看已保存的训练卷</span></a>
      <a href="#studio"><strong>组卷与 AI 出题</strong><span>选择题型与难度</span></a>
      <a href="#mistakes"><strong>错题复习</strong><span>订正与重做</span></a>
     </article>
     <article class="dashboard-card" id="dashboard-archive">
      <h2>我的学习档案</h2>
      <a href="#saved"><strong>打开学习档案</strong></a>
      <a href="/reading-notes"><strong>研究与读书笔记</strong></a>
     </article>
    </section>
    <section id="today-personal" class="today-personal"><p class="today-loading" role="status">正在读取学习记录…</p></section>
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
  StudySession.request('/api/today',{credentials:'same-origin',cache:'no-store',signal:controller.signal})
   .then(response=>{if(!response.ok)throw Error();return response.json();})
   .then(data=>{
    if(!current())return;
    target.innerHTML='<section class="today-panel" id="study-chief-root" aria-label="学习统筹"></section><section id="study-planner-root" aria-label="个性化学习计划"></section>'+this.summary(data);
    if(typeof StudyChief!=='undefined')void StudyChief.mount(target.querySelector('#study-chief-root'),controller.signal);
    const archive=screen.querySelector('#dashboard-archive');
    archive.innerHTML='<h2>我的学习档案</h2>'+[
     ['到期笔记',data.dueCount,'/literature#review'],
     ['累计错题组',data.errorSets,'#mistakes'],
     ['今日更新档案',data.recordsUpdatedToday,'#saved']
    ].map(([label,count,href])=>`<a class="dashboard-stat" href="${href}"><strong>${label}</strong><span>${Number.isSafeInteger(count)?count:'—'}</span></a>`).join('');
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
