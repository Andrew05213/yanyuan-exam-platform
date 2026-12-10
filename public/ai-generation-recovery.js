'use strict';
// Owner-scoped local request metadata. Results are fetched only by GET.
const AIGenerationRecovery={
 key(){const user=typeof PublicApp!=='undefined'&&PublicApp.session?.authenticated&&PublicApp.session.userId;return user?'hezhi-ai-recovery-v1:'+encodeURIComponent(user):null;},
 read(){try{const k=this.key(),v=k&&JSON.parse(localStorage.getItem(k)||'null');return v&&typeof v.id==='string'&&/^[-A-Za-z0-9_]{16,100}$/.test(v.id)&&v.config&&typeof v.config.topic==='string'?v:null;}catch{return null;}},
 remember(id,config){try{const k=this.key();if(k)localStorage.setItem(k,JSON.stringify({id,config,at:Date.now(),pending:true}));}catch{}},
 settle(id){try{const k=this.key(),v=this.read();if(k&&v?.id===id)localStorage.setItem(k,JSON.stringify({...v,pending:false}));}catch{}},
 forget(){try{const k=this.key();if(k)localStorage.removeItem(k);}catch{}},
 costText(p){return (p?.calls||[]).map(c=>{let amount='费用未知';if(typeof c.estimatedCostMicros==='string'&&/^\d+$/.test(c.estimatedCostMicros)){const n=c.estimatedCostMicros.padStart(7,'0');amount=c.currency+' '+n.slice(0,-6)+'.'+n.slice(-6)+'（账本估算）';}return (c.stage==='audit'?'审题':'出题')+' '+amount+(Number.isFinite(c.elapsedMs)?' / '+(c.elapsedMs/1000).toFixed(1)+'秒':'');}).join('；');},
 attach(){const target=document.getElementById('ai-recovery');if(!target)return;const saved=this.read();target.hidden=!saved;if(saved)target.querySelector('[data-ai-recovery-label]').textContent='上次出题：'+saved.config.topic+' · '+saved.config.subject+'。读取不产生模型调用。';},
 async recover(studio){const saved=this.read(),target=document.getElementById('ai-recovery');if(!saved||!target||studio.state.busy)return;const status=target.querySelector('[data-ai-recovery-status]');studio.state.busy=true;const button=document.getElementById('ai-generate');if(button)button.disabled=true;
  studio.state.formDraft=saved.config;
  studio.state.lastRequest=saved.config;
  studio.restoreForm();
  const owner=studio.generationOwner(),key=studio.generationKey(saved.config);
  try{const response=await studio.readGeneration(saved.id,20000);if(studio.generationOwner()!==owner||this.read()?.id!==saved.id)return;const p=response.progress||{};studio.state.progress=p;const labels={waiting:'未找到该请求；可能未到达服务器。',generating:'记录为正在出题。',validating:'记录为正在校验。',auditing:'记录为正在审题。',interrupted:'任务可能中断，不保证继续运行。',failed:'上次任务失败。',complete:response.items?.length?'已恢复完成的出题结果。':'原任务已完成，但暂未取回题目。'};
  if(p.stage==='complete'&&Array.isArray(response.items)&&response.items.length){studio.state.items=response.items;studio.state.selected=new Set(response.items.map(x=>x.id));studio.state.meta=response;studio.state.previewMode='practice';this.settle(saved.id);studio.state.requestId=null;studio.state.requestKey=null;studio.renderPreview();}else if(p.stage==='failed'){this.settle(saved.id);studio.state.requestId=null;studio.state.requestKey=null;}else{studio.state.requestId=saved.id;studio.state.requestKey=key;}
  const msg=(labels[p.stage]||'状态暂不可确认。')+(p.error?' '+p.error:'')+studio.progressText(p)+' '+this.costText(p);studio.showError(p.stage==='failed'?msg+' 设置已恢复，可调整或按原配置重试。':'',p.stage==='failed');studio.state.notice=msg;studio.setStatus(msg);status.textContent=msg;
  }catch(e){if(studio.generationOwner()!==owner||this.read()?.id!==saved.id)return;studio.state.requestId=saved.id;studio.state.requestKey=key;status.textContent='设置已恢复。读取任务失败：'+e.message;studio.showError('可再次读取原任务，不会重新调用模型。');}finally{studio.state.busy=false;if(studio.state.status)studio.applyStatus();}
 }
};
