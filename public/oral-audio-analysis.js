'use strict';
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- Shared classic-script global.
const OralAudioAnalysis={
 busy:false,loading:false,config:null,boundSource:null,mountVersion:0,requests:new Map(),
 init(){document.addEventListener('click',event=>{if(event.target.closest('[data-audio-analyze]'))this.analyze();if(event.target.closest('[data-audio-refresh]'))this.mount(Hub.draft);if(event.target.closest('[data-audio-use-transcript]'))this.useTranscript();});},
 html(){return '<section class="hub-panel flow-space" aria-label="原音口语分析"><h3>原音口语分析</h3><p>发音、语调和流利度的独立训练参考，不计入总分。限5分钟、10 MB以内的PCM WAV；不兼容格式仍能保存播放。</p><p id="oral-analysis-config" role="status">正在读取音频配置…</p><label class="hub-check"><input type="checkbox" id="oral-analysis-consent">我同意将本段录音和口试题目发送给上述服务商分析，可能产生API费用。</label><div class="toolbar"><button class="btn secondary" type="button" data-audio-analyze disabled>分析原始录音</button><button class="btn secondary" type="button" data-audio-refresh>刷新配置 / 已有结果</button></div><div id="oral-analysis-result" aria-live="polite"></div></section>';},
 async json(url,options={}){const r=await fetch(url,{credentials:'same-origin',cache:'no-store',...options}),data=await r.json();if(!r.ok)throw Error(data.error||'原音分析请求失败。');return data;},
 fingerprint(d){return JSON.stringify([PublicApp.session.userId||'',d?.audioId||'',d?.item||null]);},
 same(d,token,source){return Hub.draft===d&&Hub.routeToken===token&&this.fingerprint(d)===source;},
 syncSource(d){const source=this.fingerprint(d);if(source!==this.boundSource){this.transcript=null;this.boundSource=source;const consent=document.querySelector('#oral-analysis-consent'),result=document.querySelector('#oral-analysis-result');if(consent)consent.checked=false;if(result)result.textContent=d?.audioId?'当前录音暂无分析。':'';}return source;},
 updateButton(){const button=document.querySelector('[data-audio-analyze]');if(button)button.disabled=this.busy||this.loading||!this.config?.enabled||!Hub.draft?.audioId;},
 async mount(d){if(!d||!document.querySelector('#oral-analysis-config'))return;const token=Hub.routeToken,source=this.syncSource(d),version=++this.mountVersion;this.loading=true;this.updateButton();
  try{const c=await this.json('/api/oral-analysis');if(version!==this.mountVersion||!this.same(d,token,source))return;if(c.consentToken!==this.config?.consentToken)document.querySelector('#oral-analysis-consent').checked=false;this.config=c;document.querySelector('#oral-analysis-config').textContent=c.enabled?`${c.providerName} / ${c.model} · ${c.host}。仅在点击分析并确认后发送。`:c.message;if(d.meta&&!d.dirty&&d.audioId){const r=await this.json('/api/oral-analysis?recordId='+encodeURIComponent(d.meta.id));if(version===this.mountVersion&&this.same(d,token,source))this.show(r);}}
  catch(e){if(version===this.mountVersion&&this.same(d,token,source)){this.config=null;document.querySelector('#oral-analysis-config').textContent=e.message;}}
  finally{if(version===this.mountVersion){this.loading=false;this.updateButton();}}
 },
 show(data){const node=document.querySelector('#oral-analysis-result');if(!node)return;if(data.current===false||data.result?.audioId&&data.result.audioId!==Hub.draft?.audioId){node.textContent='此结果属于旧录音或旧题目，未应用到当前作答。';return;}if(data.status==='none'){node.textContent='当前录音暂无分析。';return;}if(data.status!=='succeeded'){node.textContent=data.status==='pending'?'原音分析进行中，可再次点击查询同一任务。':data.error||'状态未知，请核对用量后重试。';return;}
  const {feedback:f,metrics:m}=data.result,e=Hub.e;this.transcript={source:this.fingerprint(Hub.draft),text:f.transcript};node.innerHTML='<p><strong>原音训练参考 · '+e(f.confidence)+'置信度</strong></p>'+Hub.paragraphs(f.summary)+'<p>时长 '+e(m.durationSeconds)+'秒；英文转写词数 '+e(m.wordCount??'不适用')+'；英文语速 '+e(m.wordsPerMinute??'不适用')+'词/分钟（按转写和总时长计算，含停顿）。</p><p>估计静音 '+e(m.estimatedSilentSeconds)+'秒；≥0.3秒停顿 '+e(m.estimatedPauseCount)+'次。'+e(m.scope)+'</p>'+(f.assessable?'<h4>发音与语调</h4>'+Hub.paragraphs(f.pronunciation)+'<h4>流利度</h4>'+Hub.paragraphs(f.fluency):'<p>音频不足以评估，不生成发音或流利度结论。</p>')+'<details><summary>模型转写（请对照录音核验）</summary>'+Hub.paragraphs(f.transcript)+'</details>'+(f.transcript?'<button class="btn secondary" type="button" data-audio-use-transcript>将转写填入口试作答</button>':'')+f.issues.map(x=>'<p>'+e(x.startSeconds)+'—'+e(x.endSeconds)+'秒（近似）：'+e(x.heard)+' · '+e(x.advice)+'</p>').join('')+'<ul>'+f.practice.map(x=>'<li>'+e(x)+'</li>').join('')+'</ul><p>'+e(data.result.scope)+'</p>';
 },
 useTranscript(){
  const draft=Hub.draft,field=document.querySelector('#hub-answer');
  if(!draft||!field||!this.transcript||this.transcript.source!==this.fingerprint(draft))return;
  const text=String(this.transcript.text||'').slice(0,40000);
  if(!text)return;
  if(field.value.trim()&&!confirm('将用模型转写替换当前作答文字。继续？'))return;
  field.value=text;
  field.dispatchEvent(new Event('input',{bubbles:true}));
  field.focus();
  toast('已填入转写，请对照录音核对后保存。');
 },
 async analyze(){if(this.busy||this.loading||!this.config?.enabled)return;const d=Hub.draft,token=Hub.routeToken,audioId=d?.audioId;if(!audioId||!PublicApp.session.authenticated){toast('请登录并上传录音。');return;}const source=this.syncSource(d),consentToken=this.config.consentToken;if(!document.querySelector('#oral-analysis-consent')?.checked){toast('请先确认向音频服务商发送录音。');return;}
  this.busy=true;this.updateButton();
  try{if(!d.meta||d.dirty)await Hub.saveAttempt();if(!this.same(d,token,source)||!d.meta||d.dirty)throw Error('请等待上传完成并保存当前录音。');const key=JSON.stringify([PublicApp.session.userId,d.meta.id,audioId,d.item]);let r=await this.json('/api/oral-analysis?recordId='+encodeURIComponent(d.meta.id));if(!this.same(d,token,source))return;
   if(r.status!=='pending'){if(this.config.consentToken!==consentToken||!document.querySelector('#oral-analysis-consent')?.checked)throw Error('录音发送同意或服务商配置已变化，请重新确认。');if(!this.requests.has(key))this.requests.set(key,Hub.id('audio-request'));const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),110000);try{r=await this.json('/api/oral-analysis',{method:'POST',headers:{'Content-Type':'application/json'},signal:controller.signal,body:JSON.stringify({recordId:d.meta.id,expectedRevision:d.meta.revision,requestId:this.requests.get(key),consent:true,consentToken})});}finally{clearTimeout(timer);}}
   for(let i=0;r.status==='pending'&&i<55;i++){if(!this.same(d,token,source))return;this.show(r);await new Promise(resolve=>setTimeout(resolve,2000));r=await this.json('/api/oral-analysis?jobId='+encodeURIComponent(r.jobId));}
   if(r.status!=='pending')this.requests.delete(key);if(this.same(d,token,source))this.show(r);else toast('分析保留在原录音任务中，当前页面未修改。');
  }catch(e){if(this.same(d,token,source)){const n=document.querySelector('#oral-analysis-result');if(n)n.textContent=e.name==='AbortError'?'等待超时；再次点击将查询原请求，避免重复调用。':e.message;}}
  finally{this.busy=false;this.updateButton();}
 },
 pcmBlob(buffer){const rate=16000,frames=Math.floor(buffer.duration*rate);if(!frames||buffer.duration>300)throw Error('录音超过分析时长。');const bytes=new ArrayBuffer(44+frames*2),v=new DataView(bytes),put=(p,s)=>[...s].forEach((c,i)=>v.setUint8(p+i,c.charCodeAt(0)));put(0,'RIFF');v.setUint32(4,36+frames*2,true);put(8,'WAVE');put(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,rate,true);v.setUint32(28,rate*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);put(36,'data');v.setUint32(40,frames*2,true);const channels=Array.from({length:buffer.numberOfChannels},(_,i)=>buffer.getChannelData(i));for(let i=0;i<frames;i++){const pos=i*buffer.sampleRate/rate,low=Math.floor(pos),high=Math.min(buffer.length-1,low+1),f=pos-low;let x=0;for(const c of channels)x+=c[low]*(1-f)+c[high]*f;x=Math.max(-1,Math.min(1,x/channels.length));v.setInt16(44+i*2,Math.round(x*(x<0?32768:32767)),true);}return new Blob([bytes],{type:'audio/wav'});},
 async prepareUpload(file){if(file.size>8*1024*1024)return file;const Context=window.AudioContext||window.webkitAudioContext;if(!Context)return file;let context;try{context=new Context();return this.pcmBlob(await context.decodeAudioData(await file.arrayBuffer()));}catch{return file;}finally{try{await context?.close();}catch{}}}
};
