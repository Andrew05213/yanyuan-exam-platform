'use strict';
const OralAudioAnalysis={
 busy:false,loading:false,config:null,boundSource:null,mountVersion:0,requests:new Map(),
 subscribers:new Set(),
 init(){
  // Leave local drafts intact. Results in memory belong only to the active document.
  window.addEventListener('pagehide',event=>{if(!event.persisted)this.transcript=null;});
 },
 actions(draft){
  const token=Hub.routeToken;
  const active=()=>Hub.draft===draft&&Hub.routeToken===token&&StudySession.current();
  return {
   subscribe:listener=>{this.subscribers.add(listener);return()=>this.subscribers.delete(listener);},
   canAnalyze:()=>this.ready(draft),
   analyze:()=>{if(active())return this.analyze();},
   refresh:()=>{if(active())return this.mount(draft);},
  };
 },
 ready(draft){
  return !!draft&&Hub.draft===draft&&!this.busy&&!this.loading&&!!this.config?.enabled&&!!draft.audioId&&!draft.audioFormatIssue;
 },
 resultMessage(node,message){
  StudyHome.clear(node);
  node.textContent=message;
 },
 async json(url,options={}){const r=await StudySession.request(url,{credentials:'same-origin',cache:'no-store',...options}),data=await r.json();if(!r.ok)throw Error(data.error||'原音分析请求失败。');return data;},
 fingerprint(d){return JSON.stringify([PublicApp.session.userId||'',d?.audioId||'',d?.item||null]);},
 same(d,token,source){return Hub.draft===d&&Hub.routeToken===token&&this.fingerprint(d)===source;},
 syncSource(d){const source=this.fingerprint(d);if(source!==this.boundSource){this.transcript=null;this.boundSource=source;const consent=document.querySelector('#oral-analysis-consent'),result=document.querySelector('#oral-analysis-result');if(consent)consent.checked=false;if(result)this.resultMessage(result,d?.audioId?'当前录音暂无分析。':'');}return source;},
 updateButton(){
  const button=document.querySelector('[data-audio-analyze]');
  if(button)button.disabled=!this.ready(Hub.draft);
  for(const update of this.subscribers)update();
 },
 async mount(d){if(!d||!document.querySelector('#oral-analysis-config'))return;const token=Hub.routeToken,source=this.syncSource(d),version=++this.mountVersion;this.loading=true;this.updateButton();
  this.showFormatIssue(d.audioFormatIssue);
  try{const c=await this.json('/api/oral-analysis');if(version!==this.mountVersion||!this.same(d,token,source))return;if(c.consentToken!==this.config?.consentToken)document.querySelector('#oral-analysis-consent').checked=false;this.config=c;document.querySelector('#oral-analysis-config').textContent=c.enabled?`${c.providerName} / ${c.model} · ${c.host}。仅在点击分析并确认后发送。`:c.message;if(d.meta&&!d.dirty&&d.audioId){const r=await this.json('/api/oral-analysis?recordId='+encodeURIComponent(d.meta.id));if(version===this.mountVersion&&this.same(d,token,source))this.show(r);}}
  catch(e){if(version===this.mountVersion&&this.same(d,token,source)){this.config=null;document.querySelector('#oral-analysis-config').textContent=e.message;}}
  finally{if(version===this.mountVersion){this.loading=false;this.updateButton();}}
 },
 showFormatIssue(issue){
  const hint=document.querySelector('#oral-analysis-format');
  if(hint){hint.hidden=!issue;hint.textContent=issue||'';}
 },
 show(data){
  const node=document.querySelector('#oral-analysis-result');
  if(!node)return;
  const draft=Hub.draft;
  const stale=data.current===false||data.result?.audioId&&data.result.audioId!==draft?.audioId;
  if(stale||data.status!=='succeeded')this.transcript=null;
  if(stale)return this.resultMessage(node,'此结果属于旧录音或旧题目，未应用到当前作答。');
  if(data.status==='none')return this.resultMessage(node,'当前录音暂无分析。');
  if(data.status!=='succeeded'){
   const message=data.status==='pending'?'原音分析进行中，可再次点击查询同一任务。':
    data.error?'声音测评未完成。'+data.error:'声音测评状态未知，请核对用量后重试。';
   return this.resultMessage(node,message);
  }
  const {feedback,metrics,scope,transcriptReview}=data.result;
  const source=this.fingerprint(draft),token=Hub.routeToken;
  this.transcript={source,text:feedback.transcript,practice:Array.isArray(feedback.practice)?feedback.practice:[]};
  const current=()=>this.same(draft,token,source)&&StudySession.current();
  StudyHome.show(node,StudyFeedback.SoundResult,{
    feedback,metrics,scope,message:transcriptReview?.message||'旧版转写请对照原录音核对。',
    onSeek:seconds=>{if(current())this.seek(seconds);},
    onTranscript:()=>{if(current())this.useTranscript();},
  });
 },
 seek(seconds){const player=document.querySelector('#hub-oral-player');if(!player||!Number.isFinite(seconds)||seconds<0)return;player.currentTime=seconds;player.play().catch(()=>toast('请点击播放器继续播放。'));},
 usePractice(){const field=document.querySelector('[data-hub-field="nextStep"]'),result=this.transcript;if(!field||!result||result.source!==this.fingerprint(Hub.draft))return;const text=result.practice.join('\n');if(!text)return;if(field.value.trim()&&!confirm('将用模型建议替换现有下次改进内容。继续？'))return;field.value=text.slice(0,40000);field.dispatchEvent(new Event('input',{bubbles:true}));field.focus();toast('已填入建议，核对后请保存作答与复盘。');},
 preparePractice(){const d=Hub.draft,result=this.transcript;if(!d?.meta||d.dirty){toast('请先保存当前口语作答和复盘。');return;}if(!result||result.source!==this.fingerprint(d)||!result.practice[0])return;if(d.item?.language!=='English'){toast('当前专项出题仅支持英语书面表达；可使用今日任务记录这条建议。');return;}AIStudio.prepareReview({focus:result.practice[0],topic:'英语口语相关书面表达',type:'correction'});},
 planPractice(){const d=Hub.draft,result=this.transcript;if(!d?.meta||d.dirty){toast('请先保存当前口语作答和复盘。');return;}if(!result||result.source!==this.fingerprint(d)||!result.practice[0])return;ReportPractice.suggestion={title:('口语训练 · '+result.practice[0]).slice(0,200),minutes:15};navigate('today');},
 useTranscript(){
  const draft=Hub.draft,field=document.querySelector('#hub-answer');
  if(!draft||!field||!this.transcript||this.transcript.source!==this.fingerprint(draft))return;
  const text=String(this.transcript.text||'').slice(0,40000);
  if(!text)return;
  if(field.value.trim()&&!confirm('将用模型转写替换当前作答文字。继续？'))return;
  draft.answerNeedsReview=true;
  field.value=text;
  field.dispatchEvent(new Event('input',{bubbles:true}));
  field.focus();
  toast('已填入转写，请对照录音核对后保存。');
 },
 async analyze(){if(this.busy||this.loading||!this.config?.enabled)return;const d=Hub.draft,token=Hub.routeToken,audioId=d?.audioId;if(d?.audioFormatIssue){this.showFormatIssue(d.audioFormatIssue);return;}if(!audioId||!PublicApp.session.authenticated){toast('请登录并上传录音。');return;}const source=this.syncSource(d),consentToken=this.config.consentToken;if(!document.querySelector('#oral-analysis-consent')?.checked){toast('请先确认向音频服务商发送录音。');return;}
  this.busy=true;this.updateButton();
  try{if(!d.meta||d.dirty)await Hub.saveAttempt();if(!this.same(d,token,source)||!d.meta||d.dirty)throw Error('请等待上传完成并保存当前录音。');const key=JSON.stringify([PublicApp.session.userId,d.meta.id,audioId,d.item]);let r=await this.json('/api/oral-analysis?recordId='+encodeURIComponent(d.meta.id));if(!this.same(d,token,source))return;
   if(r.status==='succeeded'&&Array.isArray(r.result?.feedback?.dimensions)){this.show(r);return;}
   if(r.status!=='pending'){if(this.config.consentToken!==consentToken||!document.querySelector('#oral-analysis-consent')?.checked)throw Error('录音发送同意或服务商配置已变化，请重新确认。');if(!this.requests.has(key))this.requests.set(key,Hub.id('audio-request'));const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),110000);try{r=await this.json('/api/oral-analysis',{method:'POST',headers:{'Content-Type':'application/json'},signal:controller.signal,body:JSON.stringify({recordId:d.meta.id,expectedRevision:d.meta.revision,requestId:this.requests.get(key),consent:true,consentToken})});}finally{clearTimeout(timer);}}
   for(let i=0;r.status==='pending'&&i<55;i++){if(!this.same(d,token,source))return;this.show(r);await new Promise(resolve=>setTimeout(resolve,2000));r=await this.json('/api/oral-analysis?jobId='+encodeURIComponent(r.jobId));}
   if(r.status!=='pending')this.requests.delete(key);if(this.same(d,token,source))this.show(r);else toast('分析保留在原录音任务中，当前页面未修改。');
  }catch(e){if(this.same(d,token,source)){const n=document.querySelector('#oral-analysis-result');if(n)this.resultMessage(n,e.name==='AbortError'?'等待超时；再次点击将查询原请求，避免重复调用。':e.message);}}
  finally{this.busy=false;this.updateButton();}
 },
 pcmBlob(buffer){const rate=16000,frames=Math.floor(buffer.duration*rate);if(!frames||buffer.duration>300)throw Error('录音超过分析时长。');const bytes=new ArrayBuffer(44+frames*2),v=new DataView(bytes),put=(p,s)=>[...s].forEach((c,i)=>v.setUint8(p+i,c.charCodeAt(0)));put(0,'RIFF');v.setUint32(4,36+frames*2,true);put(8,'WAVE');put(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,rate,true);v.setUint32(28,rate*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);put(36,'data');v.setUint32(40,frames*2,true);const channels=Array.from({length:buffer.numberOfChannels},(_,i)=>buffer.getChannelData(i));for(let i=0;i<frames;i++){const pos=i*buffer.sampleRate/rate,low=Math.floor(pos),high=Math.min(buffer.length-1,low+1),f=pos-low;let x=0;for(const c of channels)x+=c[low]*(1-f)+c[high]*f;x=Math.max(-1,Math.min(1,x/channels.length));v.setInt16(44+i*2,Math.round(x*(x<0?32768:32767)),true);}return new Blob([bytes],{type:'audio/wav'});},
 async prepareUpload(file,convert){
  if(!convert||file.size>8*1024*1024)return {file};
  const Context=window.AudioContext||window.webkitAudioContext;
  if(!Context)return {file};
  let context;
  try{
   context=new Context();
   const decoded=await context.decodeAudioData(await file.arrayBuffer());
   if(decoded.duration<1||decoded.duration>300)return {file,issue:'录音已保留，可回放。请重新录制或剪裁到 1–300 秒后再分析。'};
   return {file:this.pcmBlob(decoded)};
  }catch{return {file};}
  finally{try{await context?.close();}catch{}}
 }
};
