'use strict';
const StudyChief={
 async mount(root,signal){
  if(!root)return;
  root.innerHTML='<p role="status">正在汇总学习记录…</p>';
  try{
   const response=await fetch('/api/study-chief',{cache:'no-store',credentials:'same-origin',signal});
   if(!response.ok)throw Error();
   const data=await response.json();
   if(root.isConnected&&!signal.aborted)this.render(root,data);
  }catch{
   if(signal.aborted||!root.isConnected)return;
   root.innerHTML='<p role="status">统筹概览暂不可用。</p><button type="button" class="btn secondary">重试</button>';
   root.querySelector('button').onclick=()=>this.mount(root,signal);
  }
 },
 render(root,data){
  const e=escapeHTML;
  const ratio=stat=>stat.answered?stat.correct+' / '+stat.answered:'暂无可判定的作答';
  const links={study:'学习计划检查',review:'复习提醒',admissions:'招生信息检查',document:'资料关联',research:'研究检查',ai:'AI 出题',quality:'质量检查',chief:'学习统筹建议'};
  const statuses={succeeded:'已完成',success:'已完成',failed:'失败',running:'执行中',pending:'待执行',skipped:'已跳过',unknown:'状态未知'};
  root.innerHTML=`
   <div class="today-panel-head"><h2>学习统筹</h2><a href="#report">学习报告</a></div>
   <div class="today-metrics">
    <a href="#study-planner-root" data-chief-plan><strong>${data.plan?data.plan.done+' / '+data.plan.total:'未排期'}</strong><span>今日任务</span></a>
    <a href="/literature#review"><strong>${data.dueNotes}</strong><span>到期笔记</span></a>
    <a href="#report"><strong>${ratio(data.observed.first)}</strong><span>首次可见作答 · 答对 / 已答</span></a>
    <a href="#report"><strong>${ratio(data.observed.repeat)}</strong><span>同题后续作答 · 答对 / 已答</span></a>
   </div>
   <div class="today-columns">
    <div>
     <h3>备考安排</h3>
     ${data.exams.length?'<ul>'+data.exams.map(item=>'<li><a href="#admissions">'+e(item.school)+'</a> '+e(item.date.replace('T',' '))+' · '+item.daysLeft+' 天内</li>').join('')+'</ul><p class="hub-form-note">日期来自你在择校中录入的安排。</p>':'<p>暂无已录入的未来考试。可在 <a href="#admissions">保送择校</a> 添加。</p>'}
    </div>
    <div>
     <h3>优先复习建议</h3>
     ${data.focus.length?data.focus.map((item,index)=>`<article class="flow-space">
      <strong>${e(item.subject+' · '+item.tag)}</strong>
      <p>${item.uniqueWrong} 道不同错题 · ${item.evidence.map(link=>'<a href="'+e(link.href)+'">'+e(link.title)+'</a>').join(' · ')}</p>
      <button class="btn secondary" type="button" data-chief-suggestion="${index}">填入今日计划</button>
     </article>`).join(''):'<p>目前没有足够的错题证据。保存作答或错题后再查看。</p>'}
     <p class="hub-form-note">按已保存的错题记录推荐。样本不足时不推断能力。</p>
    </div>
   </div>
   <details>
    <summary>最近记录与自动任务</summary>
    <ul>${data.training.map(item=>'<li><a href="'+e(item.href)+'">'+e(item.title||'训练记录')+'</a></li>').join('')||'<li>暂无训练记录</li>'}</ul>
    <ul>${data.runs.map(run=>'<li>'+e(links[run.kind]||'自动任务')+' · '+e(statuses[run.status]||'状态未知')+'</li>').join('')||'<li>暂无任务运行记录</li>'}</ul>
    <a href="#task-center">打开任务中心</a>
   </details>
   ${data.observed.truncated?'<p class="hub-form-note">本页仅汇总最近可读取的部分训练记录。</p>':''}`;
  root.querySelector('[data-chief-plan]').onclick=event=>{
   event.preventDefault();
   document.querySelector('#study-planner-root')?.scrollIntoView({block:'start'});
  };
  root.querySelectorAll('[data-chief-suggestion]').forEach(button=>button.onclick=()=>{
   const item=data.focus[Number(button.dataset.chiefSuggestion)];
   if(item&&typeof StudyPlanner!=='undefined')StudyPlanner.openSuggestion({title:(item.subject+' · 复习 '+item.tag).slice(0,200),minutes:15});
  });
 },
};
