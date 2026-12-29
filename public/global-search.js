'use strict';
(() => {
 const categories={all:'全部资料',questions:'站内分级题库',bank:'我的 AI 题库',literature:'文学作品','literary-entities':'文学知识实体','digital-texts':'私人数字文献','literary-relations':'文学知识关系',admissions:'保送招生资料',notes:'私人笔记',mistakes:'错题',archives:'学习档案',references:'学术文献',projects:'研究项目',imports:'导入试卷'};
 const node=(tag,text)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;return el;};
 let dialog,form,filters,status,quick,results,controller,opener,lastQuery;
 let serial=0;

 function cancel(){
  serial++;
  controller?.abort();
  lastQuery=null;
 }

 function reset(){
  cancel();
  form.reset();
  filters.open=false;
  quick.replaceChildren();
  results.replaceChildren();
  status.textContent='输入关键词搜索站内资料。';
 }

 function select(name,label,options){
  const field=node('label',label),input=node('select');
  input.name=name;
  for(const [value,text] of options){
   const option=node('option',text);
   option.value=value;
   input.append(option);
  }
  field.append(input);
  return field;
 }

 function setup(){
  if(dialog)return;
  dialog=node('dialog');
  dialog.id='global-search-dialog';
  dialog.className='global-search-dialog';
  dialog.setAttribute('aria-labelledby','gs-title');

  const head=node('header'),title=node('h2','全站搜索'),close=node('button','关闭');
  title.id='gs-title';
  close.type='button';
  close.onclick=()=>dialog.close();
  head.append(title,close);

  form=node('form');
  form.id='gs-form';
  const input=node('input');
  input.name='q';
  input.type='search';
  input.maxLength=100;
  input.required=true;
  input.autocomplete='off';
  input.placeholder='搜索题目、作品、笔记或学校';
  input.setAttribute('aria-label','搜索关键词');

  const row=node('div'),submit=node('button','搜索');
  row.className='gs-query-row';
  submit.type='submit';
  row.append(input,submit);

  filters=node('details');
  filters.className='gs-filter-panel';
  const fields=node('div');
  fields.className='gs-filters';
  const school=select('school','学校',[['','不限']]);
  fields.append(
   select('category','资料类型',Object.entries(categories)),
   select('subject','科目',[['','不限'],...['英语','语文','数学','文学口试','日本国别'].map(x=>[x,x])]),
   select('language','语种',[['','不限'],['zh','中文'],['ja','日语'],['en','英语'],['de','德语'],['fr','法语'],['es','西班牙语'],['ru','俄语'],['ar','阿拉伯语'],['ko','朝鲜语／韩语'],['hi','印地语'],['he','希伯来语'],['sa-pi','梵语与巴利语'],['ur','乌尔都语'],['other','其他语言'],['unknown','未分类']]),
   school
  );
  const help=node('p','筛选只匹配有相应标注的资料。');
  help.className='gs-help';
  filters.append(node('summary','筛选条件'),fields,help);
  form.append(row,filters);
  status=node('p');
  status.setAttribute('role','status');
  quick=node('div');
  quick.className='gs-quick';
  results=node('div');
  results.id='gs-results';
  dialog.append(head,form,status,quick,results);
  document.body.append(dialog);

  fetch('/schools.json',{cache:'force-cache'}).then(r=>r.json()).then(data=>{
   const input=school.querySelector('select');
   for(const item of data.schools||[]){
    const option=node('option',item.short||item.name);
    option.value=item.id;
    input.append(option);
   }
  }).catch(()=>{});

  form.addEventListener('submit',event=>{
   event.preventDefault();
   void search(Object.fromEntries(new FormData(form)));
  });
  form.addEventListener('input',()=>{
   cancel();
   results.replaceChildren();
   renderQuick();
  });
  dialog.addEventListener('keydown',event=>{
   if(event.key==='Escape'&&!event.isComposing){
    event.preventDefault();
    dialog.close();
   }
  });
  dialog.addEventListener('close',()=>{
   if(dialog.open)return;
   reset();
   if(opener?.isConnected)opener.focus();
  });
 }

 function open(trigger){
  setup();
  if(dialog.open)return;
  opener=trigger||document.activeElement;
  reset();
  dialog.showModal();
  form.elements.q.focus();
 }

 async function renderQuick(){
  quick.replaceChildren();
  const q=form.elements.q.value.trim();
  status.textContent=q?'按回车搜索全部资料。':'输入关键词搜索站内资料。';
  if(!q||Array.from(form.querySelectorAll('select')).some(field=>field.value&&field.value!=='all'))return;
  if(typeof findPracticeSearchHits!=='function')return;
  const ticket=serial;
  if(typeof StudyResources!=='undefined'){
   if(!StudySession.current())return;
   try{await StudyResources.ready(['bank','schools']);}catch{return;}
   if(ticket!==serial||!dialog.open||!StudySession.current())return;
  }
  const hits=findPracticeSearchHits(q);
  if(!hits.length)return;
  const section=node('section');
  section.append(node('h3','训练速查'));
  for(const hit of hits){
   const button=node('button');
   button.type='button';
   button.className='gs-quick-hit';
   button.append(node('strong',hit.title),node('span',hit.description));
   button.onclick=()=>{
    dialog.close();
    openPracticeSearchHit(hit);
   };
   section.append(button);
  }
  quick.append(section);
 }

 function safeHref(href){
  if(typeof href!=='string'||!href.startsWith('/')||href.startsWith('//'))return null;
  try{
   const parsed=new URL(href,location.origin);
   return parsed.origin===location.origin?parsed.pathname+parsed.search+parsed.hash:null;
  }catch{return null;}
 }

 function renderGroup(group,target){
  target.querySelector('[data-gs-more]')?.remove();
  for(const hit of group.items){
   const article=node('article');
   article.append(node('strong',hit.title),node('p',hit.description));
   if(hit.stems?.length){
    const detail=node('details');
    detail.append(node('summary','查看题干'));
    for(const stem of hit.stems)detail.append(node('p',stem));
    article.append(detail);
   }
   const href=safeHref(hit.href);
   if(href){
    const link=node('a',hit.action||'打开原记录');
    link.href=href;
    link.onclick=()=>dialog.close();
    article.append(link);
   }
   target.append(article);
  }
  if(group.next!==null&&group.next!==undefined){
   const more=node('button','加载更多'+(categories[group.category]||''));
   more.type='button';
   more.dataset.gsMore='';
   more.onclick=()=>{if(lastQuery)void search({...lastQuery,category:group.category,offset:String(group.next)},target);};
   target.append(more);
  }
 }

 async function search(params,section){
  const q=String(params.q||'').trim();
  if(!q){status.textContent='请输入关键词。';form.elements.q.focus();return;}
  const ticket=++serial;
  controller?.abort();
  controller=new AbortController();
  status.textContent='正在检索…';
  if(!section){
   quick.replaceChildren();
   results.replaceChildren();
   lastQuery=params;
  }
  try{
   const response=await (typeof PublicApp==='undefined'?fetch:StudySession.request)('/api/global-search?'+new URLSearchParams({...params,q}),{cache:'no-store',credentials:'same-origin',signal:controller.signal});
   const data=await response.json();
   if(!response.ok)throw Error(data.error||'检索失败');
   if(ticket!==serial||!dialog.open)return;
   let count=0;
   for(const group of data.groups){
    count+=group.items.length;
    const target=section||node('section');
    if(!section){
     if(!group.items.length)continue;
     target.dataset.gsCategory=group.category;
     target.append(node('h3',categories[group.category]||group.category));
     results.append(target);
    }
    renderGroup(group,target);
   }
   status.textContent=count?(section?'已加载 '+count+' 条。':'本页 '+count+' 条匹配结果。'):'没有匹配结果。请调整关键词或筛选。';
   if(!section&&!count){
    renderQuick();
    status.textContent='全站检索没有匹配结果。';
   }
  }catch(error){
   if(ticket!==serial||!dialog.open)return;
   if(!section)renderQuick();
   status.textContent=(error.message||'检索失败')+'。可以重新搜索。';
  }
 }

 document.addEventListener('click',event=>{
  const trigger=event.target.closest?.('[data-global-search-open]');
  if(trigger){
   event.preventDefault();
   open(trigger);
  }
 });
 document.addEventListener('keydown',event=>{
  if(event.defaultPrevented||event.isComposing||document.querySelector('dialog[open]'))return;
  if((event.ctrlKey||event.metaKey)&&!event.altKey&&event.key.toLowerCase()==='k'){
   event.preventDefault();
   open();
  }
 });
 window.__hezhiSearchReady=true;
})();
