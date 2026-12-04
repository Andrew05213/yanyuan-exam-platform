'use strict';

const LibraryCenter=(()=>{
 const categories={files:'上传文件',references:'学术文献',works:'关联作品',notes:'笔记',analyses:'分析成果',reports:'研究报告',training:'训练材料'};
 const tasks={admissions:'招生监测',study:'学习计划提醒',review:'复习提醒',document:'文档处理',research:'研究提醒',ai:'AI 定时出题',quality:'质量检查'};
 const schools={pku:'北京大学',thu:'清华大学',fudan:'复旦大学',speit:'上海交通大学',zju:'浙江大学',whu:'武汉大学',ruc:'中国人民大学',bfsu:'北京外国语大学',nju:'南京大学',sisu:'上海外国语大学'};
 const descriptions={
  admissions:'定期核对所选学校的招生官网。页面有变化时，请打开官网核对具体公告。',
  study:'检查今天的个人学习计划，记录尚待完成的任务。',
  review:'检查已到复习日期的个人笔记。',
  document:'检查所选文档的最新版本，并提供原文和关联建议入口。',
  research:'检查进行中的私人研究项目是否还有待完成的里程碑。',
  ai:'按主题生成 1 道进阶英语文学文化常识题。每次会调用出题和独立审题模型，结果需要在组卷工作台确认。',
  quality:'检查个人题库中的待审核题目和未处理的质量反馈。',
 };
 const btn=(label,action)=>{
  const el=document.createElement('button');
  el.type='button';el.className='btn secondary';el.textContent=label;el.onclick=action;
  return el;
 };
 function link(label,href){
  const url=new URL(href,location.origin);
  const el=document.createElement('a');
  el.textContent=label;
  if((url.origin===location.origin||url.protocol==='https:')&&href)el.href=url.href;
  return el;
 }
 function options(values,selected){
  return Object.entries(values).map(([id,title])=>'<option value="'+escapeHTML(id)+'"'+(id===selected?' selected':'')+'>'+escapeHTML(title)+'</option>').join('');
 }
 async function request(endpoint,query={},body){
  const res=await fetch('/api/'+endpoint+(Object.keys(query).length?'?'+new URLSearchParams(query):''),{cache:'no-store',...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});
  const data=await res.json();
  if(!res.ok)throw Object.assign(Error(data.error||'操作失败，请稍后重试。'),{status:res.status});
  return data;
 }
 function library(root){
  root.innerHTML='<form class="hub-panel" id="library-query"><div class="toolbar"><label>类别<select name="category">'+options(categories,'files')+'</select></label><label>关键词<input type="search" name="q" maxlength="120"></label><button class="btn primary">搜索</button></div></form><section class="hub-panel"><p role="status"></p><ul class="project-list"></ul><div class="toolbar" data-pages></div></section>';
  const form=root.querySelector('form'),status=root.querySelector('[role=status]'),list=root.querySelector('ul'),pages=root.querySelector('[data-pages]');
  let seq=0;
  async function load(offset=0,filters=Object.fromEntries(new FormData(form))){
   const issued=++seq;
   status.textContent='正在读取资料…';list.replaceChildren();pages.replaceChildren();
   try{
    const data=await request('library-center',{...filters,offset:String(offset)});
    if(!root.isConnected||issued!==seq)return;
    status.textContent=data.items.length?'':'这个类别暂无符合条件的资料。';
    for(const item of data.items){
     const row=document.createElement('li'),detail=document.createElement('span');
     detail.textContent=item.detail;detail.style.overflowWrap='anywhere';
     const source=link(item.title,item.href);source.style.overflowWrap='anywhere';
     row.append(source,detail);list.append(row);
    }
    if(offset)pages.append(btn('上一页',()=>load(Math.max(0,offset-24),filters)));
    if(data.next!==null)pages.append(btn('下一页',()=>load(data.next,filters)));
   }catch(e){
    if(issued===seq){status.textContent=e.message;pages.append(btn('重试',()=>load(offset,filters)));}
   }
  }
  form.onsubmit=e=>{e.preventDefault();void load();};
  form.elements.category.onchange=()=>void load();
  void load();
 }
 function scheduler(root){
  const params=new URLSearchParams(location.search),doc=params.get('taskDocument')||'';
  root.innerHTML='<section class="hub-panel"><div class="section-top"><h2>后台调度状态</h2><a href="/api/health">查看完整健康检查</a></div><p role="status" data-scheduler-health>正在检查后台触发…</p><button type="button" class="btn secondary" data-scheduler-refresh>重新检查</button></section><section class="hub-panel"><form id="task-settings"><fieldset><legend>任务设置</legend><label>任务类型<select id="task-kind">'+options(tasks,doc?'document':'admissions')+'</select></label><p data-task-description></p><div data-task-settings></div></fieldset></form><p role="status" data-task-status></p></section><section class="hub-panel"><h2>运行记录</h2><ul class="project-list" data-task-log></ul></section>';
  const fields=root.querySelector('fieldset'),kind=root.querySelector('#task-kind'),settings=root.querySelector('[data-task-settings]'),status=root.querySelector('[data-task-status]'),log=root.querySelector('[data-task-log]'),description=root.querySelector('[data-task-description]'),healthStatus=root.querySelector('[data-scheduler-health]'),healthRefresh=root.querySelector('[data-scheduler-refresh]');
  async function checkHealth(){
   healthRefresh.disabled=true;healthStatus.textContent='正在检查后台调度…';
   try{const response=await fetch('/api/health',{cache:'no-store'}),health=await response.json(),scheduler=health.checks?.scheduler,schema=health.checks?.schema;
    if(schema?.status!=='ok')healthStatus.textContent='数据库结构尚未通过验收：请核对 0033/0034 迁移。';
    else if(scheduler?.status==='ok')healthStatus.textContent='后台调度正常 · 最近触发 '+Hub.dateText(scheduler.lastScheduledAt,true)+' · 约 '+scheduler.ageMinutes+' 分钟前。';
    else if(scheduler?.status==='unobserved')healthStatus.textContent='尚未观测到后台触发。请核对 Worker Cron 配置；首次触发后此处会显示时间。';
    else if(scheduler?.status==='stale')healthStatus.textContent='后台触发已超过 70 分钟，尚不能确认定时任务正常运行。';
    else if(scheduler?.status==='clock_skew')healthStatus.textContent='后台调度时间异常，请核对 Worker 运行环境时间。';
    else healthStatus.textContent='后台调度状态暂不可用，请稍后重新检查。';
   }catch{healthStatus.textContent='暂时无法读取后台调度状态，请检查网络后重试。';}
   finally{healthRefresh.disabled=false;}
  }
  healthRefresh.onclick=()=>void checkHealth();void checkHealth();
  let data,docs=[],busy=false,firstTarget=doc;
  function draw(){
   const key=kind.value,row=data?.tasks.find(t=>t.kind===key);
   description.textContent=descriptions[key];
   const docChoices=Object.fromEntries(docs.map(d=>[d.text_id,JSON.parse(d.metadata).title]));
   const target=firstTarget||row?.target||'';
   firstTarget='';
   const object=key==='admissions'?'<label>学校<select id="task-target">'+options(schools,target)+'</select></label>':key==='document'?'<label>文档<select id="task-target">'+options({'':'请选择已保存的文档',...docChoices},target)+'</select></label>':key==='ai'?'<label>出题主题<input id="task-target" maxlength="60" value="'+escapeHTML(target)+'"></label><label><input type="checkbox" id="task-consent"> 确认按这个周期调用模型，计入现有用量</label>':'';
   settings.innerHTML=object+'<label>执行间隔<select id="task-interval">'+options({6:'6 小时',12:'12 小时',24:'24 小时',48:'48 小时',168:'7 天'},String(row?.intervalHours||24))+'</select></label>'+
     '<p data-task-state></p><div class="toolbar" data-task-actions></div>';
   const state=settings.querySelector('[data-task-state]'),actions=settings.querySelector('[data-task-actions]');
   state.textContent=row?.enabled?'已启用 · 下次 '+Hub.dateText(row.nextAt,true):(row?'已暂停':'尚未启用');
   function save(enabled){
    return run({action:'save',kind:key,revision:row?.revision||0,enabled,intervalHours:Number(settings.querySelector('#task-interval').value),target:enabled?(settings.querySelector('#task-target')?.value.trim()||''):(row?.target||''),confirm:settings.querySelector('#task-consent')?.checked===true},enabled?'设置已保存。':'任务已暂停。');
   }
   actions.append(btn(row?.enabled?'保存设置':'启用任务',()=>save(true)));
   if(row?.enabled)actions.append(btn('暂停任务',()=>save(false)),btn('立即执行',()=>run({action:'run',kind:key,revision:row.revision},'本次运行结果已记录。')));
   if(key==='document')actions.append(link('打开数字人文工作台','/humanities'));
   if(key==='quality')actions.append(link('查看构建与回归 CI','https://github.com/Andrew05213/yanyuan-exam-platform/actions/workflows/ci.yml'));
   if(key==='ai')actions.append(link('AI 使用记录','/?aiHistory=1#today'),link('前往 AI 出题','/?aiStudio=1#studio'));
   log.replaceChildren();
   for(const item of data?.runs||[]){
    const row=document.createElement('li'),main=document.createElement('div'),title=document.createElement('strong'),detail=document.createElement('p');
    const state={succeeded:'成功',failed:'失败',running:'执行中'}[item.status]||item.status;
    title.textContent=state+' · '+Hub.dateText(item.startedAt,true);
    detail.textContent=item.result?.message||'等待执行完成。';
    main.append(title,detail);row.append(main);
    if(item.result?.href)row.append(link(item.result.source?'打开招生官网':'查看详情',item.result.href));
    log.append(row);
   }
   if(!log.childElementCount){const empty=document.createElement('li');empty.textContent='暂无运行记录。';log.append(empty);}
  }
  async function refresh(){data=await request('task-center',{kind:kind.value});if(root.isConnected)draw();}
  async function run(body,message=''){
   if(busy||!root.isConnected)return;
   busy=true;fields.disabled=true;status.textContent='正在处理…';
   try{
    if(body)await request('task-center',{},body);
    if(kind.value==='document')docs=await request('humanities');
    await refresh();
    status.textContent=message;
   }catch(e){
    status.textContent=e.message+' ';
    if(e.status===409){try{await refresh();}catch{}}
    status.append(btn('刷新',()=>run(null)));
   }finally{fields.disabled=false;busy=false;}
  }
  root.querySelector('form').onsubmit=e=>e.preventDefault();
  kind.onchange=()=>void run(null);
  void run({action:'due'});
 }
 function render(view){
  const task=view==='task-center',name=task?'任务中心':'统一资料库';
  if(!PublicApp.session.authenticated){PublicApp.gate('登录后打开'+name);return;}
  const screen=document.querySelector('#screen');
  screen.innerHTML='<section class="page-heading page-heading--split"><div><h1>'+name+'</h1><p>'+(task?'设置周期，查看成功和失败记录。':'从原模块打开和管理你的资料。')+'</p></div><div class="page-actions"></div></section><div data-library-center></div>';
  screen.querySelector('.page-actions').append(link(task?'统一资料库':'任务中心',task?'/#library-center':'/#task-center'));
  (task?scheduler:library)(screen.querySelector('[data-library-center]'));
 }
 return {render};
})();
