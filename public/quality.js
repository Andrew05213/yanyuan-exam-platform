'use strict';
const QualityUI={
 context:null,feedbackRows:[],cursor:null,loading:false,
 init(){
  Object.assign(names,{standards:'考试标准',report:'学习报告',feedback:'我的反馈'});
  $('#screen').addEventListener('click',e=>this.click(e));$('#screen').addEventListener('submit',e=>{if(e.target.id==='quality-form'){e.preventDefault();this.save(e.target);}});
 },
 e:s=>Hub.e(s),
 standards(){const e=this.e;$('#screen').innerHTML='<div class="page-heading"><h1>考试标准</h1><p>明确已知题型、待确认信息和题库缺口。专项训练的题量与考试整卷分别说明。</p></div><div class="hub-task-grid">'+Hub.data.schools.map(s=>'<article class="hub-panel"><h2>'+e(s.name)+'</h2><p>'+e(s.track)+'</p><a class="btn secondary" href="'+(ExamStandards.data.schools[s.id]?'#exam-standard/'+s.id:'#school/'+s.id)+'">'+(ExamStandards.data.schools[s.id]?'查看已录入标准':'查看要求与待确认信息')+'</a></article>').join('')+'</div>';},

 decorateMaterial(id){const m=PublicApp.editing;if(!PublicApp.session.authenticated||location.hash!=='#material/'+id||m?.id!==id)return;this.context={source:'material',sourceId:id,packet:{title:m.title}};document.querySelectorAll('article.hub-panel.flow-space').forEach((el,i)=>{const q=m.questions[i];if(!q)return;const b=document.createElement('button');b.type='button';b.className='text-link';b.dataset.quality='question-form';b.dataset.question=String(q.id??i+1);b.textContent='反馈本题问题';el.append(b);});},
 decorate(){
  if(!PublicApp.session.authenticated)return;
  const legacy=!!currentPaper,p=legacy?MistakeUI.fromLegacy(currentPaper):Hub.packet;if(!p||p.kind!=='written'&&!legacy)return;
  const sourceId=legacy?currentPaper.id:Hub.writtenMeta?.id||Hub.packetMeta?.id;if(!sourceId)return;
  this.context={source:legacy?'base':'record',sourceId,packet:p};
  if(!$('#quality-paper-actions'))$('#screen').insertAdjacentHTML('beforeend','<section id="quality-paper-actions" class="hub-panel flow-space no-print"><h2>帮助改进这份试卷</h2><p>完成后评价整卷；题目有误或解析不清时，可以逐题反馈。评价会提交给两位站点管理员，个人作答不会公开。</p><button class="btn primary" data-quality="paper-form">完成评价</button> <a class="btn secondary" href="#feedback">查看反馈进度</a></section>');
  const questions=p.blocks?.flatMap(b=>b.questions)||[];document.querySelectorAll('#screen .question').forEach(el=>{const input=el.querySelector('[data-question],[data-hub-question],[data-flow-answer]');const id=input?.dataset.question||input?.dataset.hubQuestion||input?.dataset.flowAnswer||el.querySelector('.question-num')?.textContent.trim();const q=questions.find(q=>String(q.id)===String(id));if(el.querySelector('[data-quality]')||!q)return;const b=document.createElement('button');b.type='button';b.className='text-link no-print';b.dataset.quality='question-form';b.dataset.question=String(q.id);b.textContent='反馈本题问题';el.append(b);});
 },
 form(kind,qid){
  const c=this.context;if(!c)return;this.formContext={...c,kind,questionId:qid};Hub.page('saved','提交质量反馈');
  const e=this.e;$('#screen').innerHTML='<div class="page-heading"><h1>'+(kind==='paper'?'整卷完成评价':'题目质量反馈')+'</h1><p>'+e(c.packet.title)+(qid?' · 第 '+e(qid)+' 题':'')+'</p></div><form id="quality-form" class="hub-panel hub-form">'+(kind==='paper'?'<label>整体质量<select name="rating"><option value="5">5 · 很好</option><option value="4">4 · 较好</option><option value="3" selected>3 · 一般</option><option value="2">2 · 较差</option><option value="1">1 · 很差</option></select></label><label>难度感受<select name="difficulty"><option value="suitable">适中</option><option value="easy">偏易</option><option value="hard">偏难</option></select></label><label class="hub-check"><input type="checkbox" name="completed" required>我已完成这份练习；这是我的完成评价。</label>':'<label>问题类型<select name="category"><option value="answer">答案可能有误</option><option value="analysis">解析不清或不完整</option><option value="difficulty">难度不符</option><option value="format">题型或试卷结构不符</option><option value="wording">题干歧义或排版问题</option><option value="other">其他</option></select></label>')+'<label>具体意见<textarea name="comment" maxlength="3000" rows="6" '+(kind==='question'?'required':'')+' placeholder="请描述具体位置、理由或改进建议"></textarea></label><p class="hub-form-note">同一版本、同一反馈目标再次提交会更新你的反馈并重新进入待处理状态；管理员处理不代表题目已自动修改。</p><div class="toolbar"><button class="btn primary" type="submit">提交反馈</button><button class="btn secondary" type="button" data-quality="back-packet">返回试卷</button></div><span id="quality-status" role="status"></span></form>';
 },
 async save(form){const button=form.querySelector('[type="submit"]'),c=this.formContext;if(button.disabled)return;button.disabled=true;const token=Hub.routeToken,fd=new FormData(form);try{await StudyFlow.request('/api/feedback',{source:c.source,sourceId:c.sourceId,kind:c.kind,questionId:c.questionId,category:fd.get('category'),rating:Number(fd.get('rating')),difficulty:fd.get('difficulty'),completed:fd.get('completed')==='on',comment:String(fd.get('comment')||'')});if(token!==Hub.routeToken)return;$('#quality-status').textContent='已提交给管理员，可在“我的质量反馈”查看处理结果。';}catch(e){if(token===Hub.routeToken)$('#quality-status').textContent=e.message;}finally{if(button.isConnected)button.disabled=false;}},
 async feedback(admin=false,more=false){
  if(!PublicApp.session.authenticated){PublicApp.gate('登录后查看质量反馈');return;}if(admin&&!PublicApp.session.admin){PublicApp.gate('管理员');return;}if(this.loading&&more)return;
  const token=++Hub.routeToken;this.feedbackToken=token;this.loading=true;
  if(!more){this.feedbackRows=[];this.cursor=null;this.feedbackAdmin=admin;$('#screen').innerHTML='<div class="page-heading"><h1>'+(admin?'试卷质量反馈管理':'我的质量反馈')+'</h1><p>待处理、已处理与暂不采纳的反馈均保留。'+(admin?'两位管理员权限相同；处理时请说明依据。':'整卷评价与题目纠错仅自己和站点管理员可见。')+'</p></div><div id="quality-feedback-list"></div><button class="btn secondary" data-quality="feedback-more" id="quality-more">加载更多</button>';}
  try{const params=new URLSearchParams(admin?{admin:'1'}:{});if(more&&this.cursor){params.set('beforeTime',this.cursor.time);params.set('beforeId',this.cursor.id);}const data=await StudyFlow.request('/api/feedback?'+params);if(token!==Hub.routeToken||!$('#quality-feedback-list'))return;this.feedbackRows=[...new Map([...this.feedbackRows,...data.records].map(r=>[r.id,r])).values()];this.cursor=data.next;this.renderFeedback();$('#quality-more').hidden=!data.next;}catch(e){if(token===Hub.routeToken)Hub.errorPage(e.message);}finally{if(token===this.feedbackToken)this.loading=false;}
 },
 renderFeedback(){const e=this.e;$('#quality-feedback-list').innerHTML=this.feedbackRows.length?this.feedbackRows.map(r=>'<article class="hub-panel flow-space"><h2>'+e(r.title)+' · '+(r.kind==='paper'?'整卷评价':'第 '+e(r.payload.questionId)+' 题')+'</h2><p>'+e({open:'待处理',resolved:'已处理',declined:'暂不采纳'}[r.status])+' · '+Hub.dateText(r.updatedAt,true)+'</p>'+(r.kind==='paper'?'<p>质量 '+e(r.payload.rating)+'/5 · 难度'+e({easy:'偏易',suitable:'适中',hard:'偏难'}[r.payload.difficulty])+'</p>':'<p>问题类型：'+e({answer:'答案',analysis:'解析',difficulty:'难度',format:'题型结构',wording:'表述排版',other:'其他'}[r.payload.category])+'</p><details><summary>提交时的题目快照</summary><pre class="quality-snapshot">'+e(JSON.stringify(r.payload.questionSnapshot,null,2))+'</pre></details>')+Hub.paragraphs(r.payload.comment||'未填写补充意见')+(r.adminNote?'<div class="notice">管理员处理说明：'+e(r.adminNote)+'</div>':'')+(this.feedbackAdmin?'<p class="hub-form-note">反馈人：'+e(r.ownerId)+' · 版本：'+e(r.payload.version)+'</p><label>处理说明<textarea rows="3" maxlength="2000" id="note-'+e(r.id)+'">'+e(r.adminNote)+'</textarea></label><div class="toolbar">'+[['resolved','标记已处理'],['declined','暂不采纳'],['open','重新打开']].map(([status,label])=>'<button class="btn secondary" data-quality="handle" data-id="'+e(r.id)+'" data-status="'+status+'">'+label+'</button>').join('')+'</div>':'')+'</article>').join(''):'<div class="hub-panel">暂无反馈。完成试卷后可提交整卷评价，也可逐题报告问题。</div>';},
 referenceSection(rows){
  if(!rows?.length)return '';
  const e=this.e;
  return '<section class="hub-panel"><h2>结合错题阅读</h2>'+rows.map(row=>'<article><h3>'+e(row.subject)+' · '+e(row.tag)+'</h3><p>'+e(row.uniqueWrong)+' 道不同错题匹配此知识点。</p><ul>'+row.materials.map(m=>'<li><a href="'+e(m.href)+'">'+e(m.title)+'</a></li>').join('')+'</ul><p>'+row.sources.map((r,i)=>'<a href="#'+(r.kind==='error-set'?'mistake/':'attempt/')+encodeURIComponent(r.id)+'">作答依据 '+(i+1)+'</a>').join(' · ')+'</p></article>').join('')+'</section>';
 },
 async report(){
  if(!PublicApp.session.authenticated){PublicApp.gate('登录后查看个人报告');return}
  const token=++Hub.routeToken, active=()=>token===Hub.routeToken&&StudySession.current()
  this.lastReport=null
  $('#screen').innerHTML='<div class="loading" role="status">正在整理个人错题与复习记录…</div>'
  try {
    const r=await StudyFlow.request('/api/learning-report')
    if(!active())return
    this.lastReport=r
    ReportWorkspace.render(r)
  }catch(error){
    if(active())Hub.errorPage(error.message)
  }
 },
 async click(event){const b=event.target.closest('[data-quality]');if(!b)return;const action=b.dataset.quality;
  if(action==='paper-form')this.form('paper');if(action==='question-form')this.form('question',b.dataset.question);
  if(action==='back-packet'){const c=this.formContext;if(c.source==='base')openPaper(c.sourceId);else{const target=c.source==='material'?'material/'+c.sourceId:(Hub.writtenMeta?'attempt/':'packet/')+c.sourceId;if(location.hash==='#'+target)route();else location.hash=target;}}
  if(action==='feedback-more')await this.feedback(this.feedbackAdmin,true);
  if(action==='report-export'&&this.lastReport)Hub.download('个人分析报告.json',JSON.stringify(this.lastReport,null,2));
  if(action==='handle'){b.disabled=true;const r=this.feedbackRows.find(x=>x.id===b.dataset.id);try{await StudyFlow.request('/api/feedback',{action:'handle',id:r.id,status:b.dataset.status,note:$('#note-'+r.id).value,expectedUpdatedAt:r.updatedAt});await this.feedback(true);}catch(e){toast(e.message);}finally{b.disabled=false;}}
 }
};
