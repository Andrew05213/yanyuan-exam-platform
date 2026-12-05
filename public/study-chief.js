'use strict';
const StudyChief={
 async mount(root,signal){
  if(!root)return;
  root.innerHTML='<p role="status">正在汇总学习记录…</p>';
  try{
   const response=await fetch('/api/study-chief',{cache:'no-store',credentials:'same-origin',signal});
   if(!response.ok)throw Error();
   const data=await response.json();
   if(root.isConnected&&!signal.aborted)this.render(root,data,signal);
  }catch{
   if(signal.aborted||!root.isConnected)return;
   root.innerHTML='<p role="status">统筹概览暂不可用。</p><button type="button" class="btn secondary">重试</button>';
   root.querySelector('button').onclick=()=>this.mount(root,signal);
  }
 },
 render(root,data,signal){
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
   <details data-chief-workbench class="flow-space">
    <summary>能力画像与计划草案</summary>
    <form class="sp-form" data-chief-options>
     <label>计划范围<select name="mode"><option value="daily">今日</option><option value="weekly">一周</option><option value="sprint">两周冲刺</option><option value="school">首选校专项</option><option value="review">复习</option></select></label>
     <label>开始日期<input type="date" name="start" min="${e(data.day)}" value="${e(data.day)}" required></label>
     <label>目标正确率（选填）<input type="number" name="target" min="1" max="100"></label>
     <details><summary>调整优先级权重</summary><div class="sp-grid">
      ${Object.entries(this.weights).map(([key,[label,weight]])=>'<label>'+e(label)+'<input type="number" name="'+key+'" value="'+weight+'" min="0" max="10" required></label>').join('')}
     </div></details>
     <button type="submit" class="btn primary">生成草案</button>
    </form>
    <p role="status" data-chief-status></p>
    <div data-chief-proposal></div>
   </details>
   <details>
    <summary>最近记录与自动任务</summary>
    <ul>${data.training.map(item=>'<li><a href="'+e(item.href)+'">'+e(item.title||'训练记录')+'</a></li>').join('')||'<li>暂无训练记录</li>'}</ul>
    <ul>${data.runs.map(run=>'<li>'+e(links[run.kind]||'自动任务')+' · '+e(statuses[run.status]||'状态未知')+'</li>').join('')||'<li>暂无任务运行记录</li>'}</ul>
    <a href="#task-center">打开任务中心</a>
    <h3>今日 API 记录</h3>
    ${data.usage?.length?'<ul>'+data.usage.map(row=>'<li>'+e(row.currency)+' · '+row.calls+' 次调用 · 输入 '+(row.inputTokens??'未知')+' / 输出 '+(row.outputTokens??'未知')+' token · '+(row.micros===null?'暂无费用估计':'已估计 '+e((Number(row.micros)/1000000).toFixed(6)))+' · '+row.unpriced+' 次无费用估计</li>').join('')+'</ul>':'<p>今天暂无 API 调用记录。</p>'}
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
  this.bindWorkbench(root,signal);
 },
 weights:{errors:['错题数量',5],urgency:['离考试时间',3],coverage:['首选校科目',2],gap:['距个人目标',3],
  reviewAge:['距上次出错',2],retention:['复答表现',2],workload:['可用时间',2]},
 bindWorkbench(root,signal){
  const form=root.querySelector('[data-chief-options]'),panel=root.querySelector('[data-chief-workbench]');
  const output=root.querySelector('[data-chief-proposal]'),status=root.querySelector('[data-chief-status]');
  const lock=new Set(),reject=new Set();let serial=0;
  const read=async params=>{
   const response=await fetch('/api/study-chief?'+params,{credentials:'same-origin',cache:'no-store',signal});
   const data=await response.json();
   if(!response.ok)throw Error(data.error||'草案暂不可用。');
   return data;
  };
  form.onsubmit=async event=>{
   event.preventDefault();
   const version=++serial,params=new URLSearchParams(new FormData(form));
   if(!params.get('target'))params.delete('target');
   const diagnostic=new URLSearchParams(params);diagnostic.set('view','diagnostics');
   params.set('view','planning');
   lock.forEach(id=>params.append('lock',id));
   reject.forEach(id=>params.append('reject',id));
   status.textContent='正在按记录和预算计算…';
   try{
    const [profile,plan]=await Promise.all([read(diagnostic),read(params)]);
    if(signal.aborted||!output.isConnected||version!==serial)return;
    status.textContent='草案已生成，尚未写入计划。统筹计算未调用模型。';
    this.renderDraft(output,profile,plan,lock,reject,()=>form.requestSubmit());
   }catch(error){if(!signal.aborted&&version===serial)status.textContent=error.message;}
  };
  const requested=new URL(location.href).searchParams.get('chiefPlan');
  if(['daily','weekly','review'].includes(requested)){
   form.elements.mode.value=requested;panel.open=true;form.requestSubmit();
  }
 },
 renderDraft(root,profile,plan,lock,reject,refresh){
  const e=escapeHTML;
  root.innerHTML='<h3>客观题观察</h3><div class="sp-grid">'+profile.dimensions.map(item=>
   '<section><h4>'+e(item.subject)+'</h4><p>首答 '+item.distinct.correct+' / '+item.distinct.answered+
   ' · '+(item.percent===null?'样本不足':item.percent+'%')+'</p><p>复答 '+item.repeat.correct+' / '+item.repeat.answered+'</p>'+
   (item.lastTrainingAt?'最近训练 '+e(item.lastTrainingAt.slice(0,10)):'暂无训练日期')+
   '<ul>'+item.weeks.map(week=>'<li>'+e(week.from)+' · '+week.correct+' / '+week.answered+'</li>').join('')+'</ul>'+
   item.evidence.map(record=>'<a href="'+e(record.href)+'">'+e(record.createdAt.slice(0,10))+' 原作答</a>').join(' · ')+'</section>').join('')+'</div>'+
   '<details><summary>保存的主观题评分</summary>'+Object.entries(profile.assessmentHistory).map(([key,rows])=>
   '<h4>'+e(({oral:'口试历史录入',oralAI:'口试文字 AI',essay:'作文与翻译'})[key])+'</h4>'+
   (rows.length?'<ul>'+rows.map(row=>'<li><a href="'+e(row.href)+'">'+e(row.date.slice(0,10))+' · '+e(row.type)+'</a> · '+(row.score===null?'未评分':row.score+' / 100')+(row.latest===null?'':' · 最近复评 '+row.latest+' / 100')+'</li>').join('')+'</ul>':'<p>暂无保存评分。</p>')).join('')+'</details>'+
   '<details><summary>优先级依据</summary><ul>'+profile.priorities.map(item=>'<li><strong>'+e(item.subject+' · '+item.tag)+'</strong> · '+e(item.score)+
   '<ul>'+item.factors.map(f=>'<li>'+e(this.weights[f.key][0])+'：'+(f.contribution===null?'缺证据':e(f.contribution))+'</li>').join('')+'</ul></li>').join('')+'</ul>'+
   '<p>'+e(profile.limitations[0])+'</p></details><h3>待确认计划</h3>'+
   plan.days.map(day=>'<section class="flow-space"><h4>'+e(day.date)+'</h4><p>预算 '+day.budgetMinutes+' 分钟 · 已占用 '+day.reservedMinutes+' 分钟</p>'+
   (day.tasks.length?'<ul>'+day.tasks.map(task=>'<li><a href="'+e(task.href)+'">'+e(task.title)+'</a> · '+task.minutes+
    ' 分钟'+(task.breakBefore?' · 先休息 '+task.breakBefore+' 分钟':'')+'<div class="sp-inline"><button type="button" class="btn secondary" data-chief-use="'+e(task.id)+'">填入该日计划</button>'+
    '<button type="button" class="btn secondary" data-chief-lock="'+e(task.id)+'">'+(task.locked?'解锁':'锁定候选')+'</button>'+
    '<button type="button" class="btn secondary" data-chief-reject="'+e(task.id)+'">排除此建议</button></div></li>').join('')+'</ul>':'<p>当天无新安排。</p>')+'</section>').join('')+
   (plan.deferred.length?'<p>暂未安排 '+plan.deferred.length+' 项，保留原有预算。</p>':'')+
   (reject.size?'<button type="button" class="btn secondary" data-chief-reset>恢复已排除候选</button>':'');
  const assignments=new Map(plan.days.flatMap(day=>day.tasks.map(task=>[task.id,{task,date:day.date}])));
  root.querySelectorAll('[data-chief-use]').forEach(button=>button.onclick=()=>{
   const {task,date}=assignments.get(button.dataset.chiefUse);
   StudyPlanner.openSuggestion(task,date);
  });
  root.querySelectorAll('[data-chief-lock]').forEach(button=>button.onclick=()=>{
   const id=button.dataset.chiefLock;
   if(lock.has(id))lock.delete(id);else if(lock.size<12)lock.add(id);
   refresh();
  });
  root.querySelectorAll('[data-chief-reject]').forEach(button=>button.onclick=()=>{
   const id=button.dataset.chiefReject;
   lock.delete(id);if(reject.size<12)reject.add(id);
   refresh();
  });
  root.querySelector('[data-chief-reset]')?.addEventListener('click',()=>{reject.clear();refresh();});

 },
};
