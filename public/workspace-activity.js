'use strict';
(() => {
 const names={work:'作品',entity:'文学关系',document:'数字文献',note:'笔记',reference:'参考文献',project:'研究项目',attempt:'训练记录'};
 const make=(tag,label)=>{const element=document.createElement(tag);if(label)element.textContent=label;return element;};
 const link=(title,href)=>{const a=make('a',title);a.href=href;return a;};
 const button=(label,action)=>{const b=make('button',label);b.type='button';b.onclick=action;return b;};
 const loaded=new WeakSet();
 let session;
 const identity=()=>session??=fetch('/api/session',{cache:'no-store'}).then(r=>r.json()).catch(()=>null);
 async function request(path,payload){
  const response=await fetch(path,payload?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)}:{cache:'no-store'});
  if(response.status===401)throw Error('请先登录学习账号。');
  const data=await response.json();
  if(!response.ok)throw Error(data.error||'读取失败，请稍后重试。');
  return data;
 }
 const save=(action,target)=>request('/api/workspace',{action,kind:target.kind,id:target.id,revision:target.revision});
 function mount(host){
  if(loaded.has(host))return;
  loaded.add(host);
  const kind=host.dataset.workspaceKind,id=host.dataset.workspaceId;
  if(!Object.hasOwn(names,kind)||!id)return;
  const target={kind,id,revision:Number(host.dataset.workspaceRevision||0)};
  const panel=make('details');panel.className='wachi-context';
  const heading=make('summary','相关资料');panel.append(heading);
  const region=make('div'),message=make('p');message.setAttribute('role','status');
  const content=make('div');region.append(message,content);panel.append(region);host.append(panel);
  let ready=false,busy=false;
  async function load(){
   if(ready||busy)return;
   busy=true;content.replaceChildren();message.textContent='正在读取相关资料…';
   try{
    const data=await request('/api/workspace?'+new URLSearchParams(target));
    const favorite=button(data.favorite?'取消收藏':'收藏此项',async()=>{
     favorite.disabled=true;
     try{
      const state=await save(data.favorite?'unfavorite':'favorite',target);data.favorite=state.favorite;
      favorite.setAttribute('aria-pressed',String(data.favorite));favorite.textContent=data.favorite?'取消收藏':'收藏此项';
      message.textContent=data.favorite?'已收藏。':'已取消收藏。';
     }catch(error){message.textContent=error.message;}finally{favorite.disabled=false;}
    });
    favorite.setAttribute('aria-pressed',String(data.favorite));
    content.append(favorite);
    for(const group of data.groups){
     const heading=make('h3',group.label),items=make('ul');
     for(const item of group.links){
      const row=make('li');row.append(link(item.title,item.href));
      if(item.detail)row.append(make('small',item.detail));
      items.append(row);
     }
     content.append(heading,items);
    }
    if(!data.groups.length)content.append(make('p','当前资料暂无已建立的关联。'));
    message.textContent='';ready=true;
   }catch(error){message.textContent=error.message;content.append(button('重试',load));}
   finally{busy=false;}
  }
  panel.addEventListener('toggle',()=>{if(panel.open)void load();});
  identity().then(s=>{if(s?.authenticated&&host.isConnected)void save('open',target).catch(()=>{});});
 }
 const watch='[data-workspace-kind][data-workspace-id]';
 function scan(root){
  if(root.matches?.(watch))mount(root);
  root.querySelectorAll?.(watch).forEach(mount);
 }
 const dialog=make('dialog');
 dialog.className='wachi-workspace-dialog';
 dialog.setAttribute('aria-labelledby','wachi-workspace-title');
 const title=make('h2');title.id='wachi-workspace-title';
 const close=button('关闭',()=>dialog.close()),bar=make('header'),body=make('div');
 bar.append(title,close);dialog.append(bar,body);document.body.append(dialog);
 let sequence=0;
 const fmt=new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'});
 async function show(view,offset=0){
  const sequenceAtStart=++sequence;
  const loading=make('p','正在读取…');loading.setAttribute('role','status');body.replaceChildren(loading);
  try{
   const signed=await identity();
   if(sequenceAtStart!==sequence)return;
   if(view==='account'){
    loading.replaceWith(...(signed?.authenticated?[make('p','已登录学习账号'),link('我的学习档案','/#saved'),link('我的研究项目','/#projects'),...(signed.authMode==='lan'?[link('管理账号','/auth/account')]:[]),...(signed.admin?[link('管理后台','/admin')]:[]),link('退出登录','/signout-with-chatgpt?return_to=%2F')]:[link('登录学习账号','/signin-with-chatgpt?'+new URLSearchParams({return_to:location.pathname+location.search+location.hash}))]));
    return;
   }
   if(view==='notifications'){
    if(!signed?.authenticated){loading.textContent='请登录后查看提醒。';return;}
    const today=await request('/api/today');
    if(sequenceAtStart!==sequence)return;
    const list=make('ul');
    for(const note of today.due){
     const li=make('li');li.append(link(note.title,'/reading-notes#note/'+encodeURIComponent(note.id)));list.append(li);
    }
    body.replaceChildren(make('p',today.dueCount?'待复习笔记 '+today.dueCount+' 篇。':'目前没有到期待复习的笔记。'),list,link('查看今日学习','/#today'));
    return;
   }
   const mode=view==='favorites'?'favorites':'recent';
   const data=await request('/api/workspace?'+new URLSearchParams({view:mode,offset:String(offset)}));
   if(sequenceAtStart!==sequence)return;
   const tabs=make('div');tabs.className='wachi-activity-tabs';
   for(const [key,label] of [['recent','最近操作'],['favorites','收藏']]){
    const tab=button(label,()=>void show(key));tab.setAttribute('aria-pressed',String(mode===key));tabs.append(tab);
   }
   body.replaceChildren(tabs);
   if(mode==='recent'&&data.items.length){const resume=link('继续上次工作 · '+data.items[0].title,data.items[0].href);resume.className='wachi-workspace-resume';body.append(resume);}
   if(!data.items.length)body.append(make('p',mode==='favorites'?'暂未收藏资料。':'暂无最近操作。'));
   const list=make('ul');list.className='wachi-activity-list';
   for(const item of data.items){
    const row=make('li'),info=make('div');
    info.append(item.href?link(item.title,item.href):make('span',item.title),make('small',names[item.kind]+' · '+fmt.format(new Date(item.seenAt))));
    row.append(info);
    if(item.favorite)row.append(button('取消收藏',async e=>{
     e.currentTarget.disabled=true;
     const control=e.currentTarget;
     try{await save('unfavorite',item);void show(mode,offset);}
     catch(error){control.disabled=false;const notice=make('p',error.message);notice.setAttribute('role','alert');row.append(notice);}
    }));
    list.append(row);
   }
   body.append(list);
   if(offset)body.append(button('上一页',()=>void show(mode,Math.max(0,offset-16))));
   if(data.next!==null)body.append(button('下一页',()=>void show(mode,data.next)));
  }catch(error){if(sequenceAtStart===sequence){loading.textContent=error.message;body.append(button('重试',()=>void show(view,offset)));}}
 }
 const views={history:'最近操作与收藏',notifications:'学习提醒',account:'个人中心'};
 document.addEventListener('click',event=>{
  const trigger=event.target.closest?.('[data-workspace-open]');
  if(!trigger)return;
  const view=trigger.dataset.workspaceOpen;
  if(!Object.hasOwn(views,view))return;
  title.textContent=views[view];
  if(!dialog.open)dialog.showModal();
  void show(view);
 });
 dialog.addEventListener('close',()=>{sequence++;body.replaceChildren();});
 dialog.addEventListener('click',event=>{if(event.target.closest('a'))dialog.close();});
 scan(document);
 const watcher=new MutationObserver(records=>{
  for(const record of records)for(const added of record.addedNodes)if(added.nodeType===Node.ELEMENT_NODE)scan(added);
 });
 watcher.observe(document.body,{childList:true,subtree:true});
})();
