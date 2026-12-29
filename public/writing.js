'use strict';
const WritingUI={
 draft:null,record:null,worker:null,ocrRunning:false,cancelled:false,dirty:false,uploading:false,photoPage:0,
 init(){window.addEventListener('beforeunload',e=>{if(!this.dirty)return;const slot=EssayDraft.state(this)?.slot;if(!slot||slot.scope!=='local'||slot.warning){e.preventDefault();e.returnValue='';}});},
 // Guest exercises use only the bundled public prompts. Drafts stay in this tab's memory.
 guestAnswers:new Map(),guestKind:'writing',guestIndex:0,
 renderGuest(){
  const kind=this.guestKind,materials=StudyFlow.data[kind==='writing'?'writings':'translations'],e=StudyFlow.e;
  const material=materials[this.guestIndex],q=material?.questions[0];
  $('#screen').innerHTML=`<div class="page-heading"><h1>作文与翻译</h1><p>从公开题库选题、独立作答，再对照写作提纲或参考译文。</p></div>
  <div class="notice guest-banner">访客作答仅保留在当前网页，刷新或关闭后清空。可下载原稿；登录后可使用拍照录入、AI 批改和云端档案。</div>
  <section class="hub-panel hub-form"><div class="hub-form-pair">
  <label>练习类型<select id="guest-writing-kind"><option value="writing" ${kind==='writing'?'selected':''}>英语作文</option><option value="translation" ${kind==='translation'?'selected':''}>双向笔译</option></select></label>
  <label>题目<select id="guest-writing-topic">${materials.map((item,i)=>`<option value="${i}" ${i===this.guestIndex?'selected':''}>${e(kind==='writing'?item.questions[0]?.prompt||item.title:item.title)}</option>`).join('')}</select></label>
  </div>${q?`<article class="guest-writing-prompt"><h2>本题要求</h2>${Hub.paragraphs(q.stem)}${q.text?Hub.paragraphs(q.text):''}<p class="hub-source-note">来源：${e(material.source)}</p></article>
  <label>我的作答<textarea id="guest-writing-answer" rows="10" maxlength="40000" placeholder="请在这里独立作答"></textarea></label>
  <div class="toolbar"><button class="btn secondary" type="button" id="guest-writing-download">下载作答</button>${PublicApp.loginLink('登录使用档案与批改')}</div>
  <details class="hub-reference"><summary>${kind==='writing'?'展开写作提纲':'展开参考译文'}</summary>
  ${q.reference?Hub.paragraphs(q.reference):''}${q.guide?.length?`<ol>${q.guide.map(step=>`<li>${e(step)}</li>`).join('')}</ol>`:''}
  ${q.learningPoints?.length?`<ul>${q.learningPoints.map(point=>`<li>${e(point)}</li>`).join('')}</ul>`:''}${Hub.paragraphs(q.analysis)}</details>`:'<p>暂时没有可用题目。</p>'}</section>`;
  $('#guest-writing-kind').onchange=event=>{this.guestKind=event.target.value;this.guestIndex=0;this.renderGuest();$('#guest-writing-kind').focus();};
  $('#guest-writing-topic').onchange=event=>{this.guestIndex=Number(event.target.value);this.renderGuest();$('#guest-writing-topic').focus();};
  if(!q)return;
  const answer=$('#guest-writing-answer'),download=$('#guest-writing-download');
  answer.value=this.guestAnswers.get(material.materialId)||'';
  download.disabled=!answer.value.trim();
  answer.oninput=()=>{this.guestAnswers.set(material.materialId,answer.value);download.disabled=!answer.value.trim();};
  download.onclick=()=>Hub.download('和知AI-访客作答.txt',[q.stem,q.text,'我的作答：\n'+answer.value].filter(Boolean).join('\n\n'),'text/plain;charset=utf-8');
 },
 blank(){return {schema:1,kind:'writing',schoolId:Hub.school||'pku',title:'',prompt:'',wordLimit:'',originalText:'',images:[],textConfirmed:false,status:'draft'};},
 async renderHome(){
  if(!this.draft||this.record||!EssayDraft.state(this))if(!EssayDraft.attach(this))return
  this.renderEditor();await this.search();
 },
 fromQuestion(packet,q,text){
    if(this.dirty||this.uploading||this.ocrRunning){toast('请先处理当前原稿，再移入另一道题。');navigate(this.record?'essay/'+this.record.id:'writing');return}
    const next={...this.blank(),kind:q.kind==='translation'?'translation':'writing',schoolId:packet.schoolId,title:packet.title+' · 第'+q.id+'题',prompt:q.stem+(q.text?'\n\n'+q.text:''),originalText:text,parentPacketId:packet.id,questionId:q.id}
    if(!EssayDraft.attach(this,null,next,false)){this.draft=null;this.record=null}
    navigate('writing')
 },
 async load(id){
  const token=++Hub.routeToken;$('#screen').innerHTML='<div class="loading">正在读取原稿、照片与历次批改…</div>';
  try{const r=await Hub.api('?id='+encodeURIComponent(id));if(token!==Hub.routeToken)return;if(r.kind!=='essay')throw Error('这不是作文档案');if(r.id!==id)throw Error('档案编号不一致。');try{if(EssayDraft.attach(this,r))this.renderEditor()}catch{EssayDraft.unreadable(r)}}catch(e){if(token===Hub.routeToken)Hub.errorPage(e.message);}
 },
 imageUrl(p){return '/api/attachments?id='+encodeURIComponent(p.id);},
 renderEditor(){
  const p=this.draft,locked=!!p.firstReview,textLocked=locked&&!(p.firstReview.total===null&&!p.textConfirmed),e=StudyFlow.e;
  $('#screen').innerHTML=`<div class="page-heading page-heading--split"><div><h1>原稿整理</h1><p>拍照或填写原稿，核对后保存。核对并保存后可请求 AI 批改。</p></div><div class="page-actions"><button class="btn secondary" data-flow="new-essay">新建原稿</button>${this.record?`<span class="hub-cloud-state saved">已保存 · v${this.record.revision}</span><button class="text-link" data-flow="refresh-essay">刷新批改结果</button>`:''}<span id="essay-status" class="hub-form-note" role="status"></span></div></div>${EssayDraft.tools()}<div class="flow-essay-columns"><section class="hub-panel flow-photo-panel"><div class="section-top"><h2>01 / 原稿照片</h2><span class="hub-kicker">最多12张 · 每张8MB</span></div><div class="toolbar no-print"><button class="btn secondary" data-flow="essay-gallery" ${locked?'disabled':''}>上传照片</button><button class="btn secondary" data-flow="essay-camera" ${locked?'disabled':''}>拍照</button></div><input id="essay-photo-files" type="file" accept="image/jpeg,image/png,image/webp" multiple hidden><input id="essay-camera-file" type="file" accept="image/*" capture="environment" hidden><div class="flow-photo-list" id="essay-photos">${this.imagesHTML()}</div><div class="flow-ocr-controls no-print"><label>文字类型<select id="essay-language"><option value="eng">英语</option><option value="both">中文与英语</option></select></label><button class="btn primary" data-flow="ocr-essay" id="essay-ocr-button" ${locked||!p.images.length?'disabled':''}>识别照片文字</button><button class="btn ghost" data-flow="cancel-ocr" id="essay-ocr-cancel" hidden>停止识别</button></div><div id="essay-ocr-progress" class="hub-form-note" role="status"></div><p class="hub-form-note">请对照原图核对；看不清处标记 [辨认不清]。</p></section><section class="hub-panel hub-form"><div class="section-top"><h2>02 / 核对原稿</h2>${locked?'<span class="hub-cloud-state">首次原稿已锁定</span>':''}</div><div class="hub-form-pair"><label>学校<select id="essay-school" ${this.record?'disabled':''}>${Hub.schoolOptions(p.schoolId)}</select></label><label>训练类型<select id="essay-kind" ${locked?'disabled':''}><option value="writing" ${p.kind==='writing'?'selected':''}>英语作文</option><option value="translation" ${p.kind==='translation'?'selected':''}>翻译 / 其他主观题</option></select></label></div><label>档案名称<input id="essay-title" maxlength="160" value="${e(p.title||'')}" placeholder="如：巴院观点作文 · 第一次原稿"></label><label>题目与任务要求<textarea id="essay-prompt" rows="3" ${locked?'readonly':''} placeholder="请粘贴完整题目；缺失时批改中的审题项只能暂评。">${e(p.prompt||'')}</textarea></label><label>字数要求<input id="essay-wordlimit" maxlength="100" value="${e(p.wordLimit||'')}" ${locked?'readonly':''} placeholder="如：200—250词"></label><label>原稿文字<textarea id="essay-original" maxlength="40000" rows="16" ${textLocked?'readonly':''} placeholder="识别后逐字对照原图，或直接粘贴原稿。">${e(p.originalText)}</textarea></label><div class="flow-answer-bottom"><span id="essay-wordcount">${WorkflowEngine.countWords(p.originalText)} words</span>${locked?'<button class="text-link" data-flow="duplicate-essay">修改稿另存为新练习 →</button>':''}</div><label class="hub-check"><input id="essay-confirm" type="checkbox" ${p.textConfirmed?'checked':''} ${textLocked?'disabled':''}>我已对照原图 / 原文核对，保留原稿中的语法和拼写错误</label><button class="btn primary flow-wide" data-flow="save-essay" id="essay-save-button">${this.record?'保存档案':'保存原稿与照片'} ↗</button></section></div><section class="hub-panel flow-space no-print">${AIGrading.placeholder(p.kind)}<details class="flow-space essay-review-import"><summary>导入已有的 ChatGPT 对话批改</summary><p>保存原稿 → 复制请求到 ChatGPT 批改 → 导入返回的 JSON。</p><div class="toolbar"><button class="btn secondary" data-flow="copy-essay-request">复制批改请求</button><button class="btn secondary" data-flow="export-essay">导出原稿与请求</button><button class="btn secondary" data-flow="show-essay-request">展开请求文本</button></div><textarea id="essay-request" class="flow-full-textarea" rows="9" readonly hidden></textarea><details class="flow-space"><summary>导入逐句批改 JSON</summary><p class="hub-form-note">须完整覆盖每一句原文，并使用六维百分制。导入时核对当前原稿指纹，后续复评不会覆盖首次批改。</p><textarea id="essay-review-json" class="flow-full-textarea" rows="7" placeholder='粘贴 {"essayId":"…","sourceHash":"…","review":{…}}'></textarea><div class="toolbar flow-space"><button class="btn primary" data-flow="import-essay-review">核对并归档批改</button><button class="btn secondary" data-flow="review-json-file">选择 JSON 文件</button></div><input id="essay-review-file" type="file" accept="application/json,.json" hidden><div id="essay-review-status" class="hub-form-note" role="status"></div></details></details></section><div id="essay-reviews">${this.reviewHTML()}</div><section class="flow-space"><div class="section-top"><div><h2>我的原稿与批改档案</h2></div></div><div class="hub-filter-bar"><label>关键词<input id="essay-query" type="search" placeholder="题目、原句、词块"></label><button class="btn secondary" data-flow="search-essays">检索</button></div><div id="essay-records"></div></section>`;
  EssayDraft.display(this);if(this.record)this.search();
 },
 imagesHTML(){
  const images=this.draft.images;
  if(!images.length)return '<div class="flow-photo-empty"><span>▧</span><p>上传原稿照片<br>也可以直接粘贴文字</p></div>';
  this.photoPage=Math.min(Math.max(0,this.photoPage),images.length-1);
  const image=images[this.photoPage],index=this.photoPage;
  return `<figure class="essay-page"><div class="essay-page-tools"><button type="button" class="btn secondary" data-flow="essay-prev" ${index===0?'disabled':''}>上一页</button><span>第 ${index+1} / ${images.length} 页</span><button type="button" class="btn secondary" data-flow="essay-next" ${index===images.length-1?'disabled':''}>下一页</button></div><div class="essay-image-wrap"><a href="${this.imageUrl(image)}" target="_blank" rel="noopener"><img id="essay-page-image" src="${this.imageUrl(image)}" alt="原稿第 ${index+1} 页" loading="lazy"></a><span class="essay-ocr-highlight" hidden></span></div><figcaption>${StudyFlow.e(image.filename||'照片')}${!this.draft.firstReview?` <button type="button" class="text-link" data-flow="remove-essay-image" data-index="${index}">移除</button>`:''}</figcaption>${!this.draft.firstReview?`<div class="essay-page-tools"><button type="button" class="btn secondary" data-flow="essay-rotate">顺时针旋转 90°</button><button type="button" class="btn secondary" data-flow="essay-crop-select">框选裁剪</button><button type="button" class="btn secondary" data-flow="essay-crop">按比例裁剪</button></div><p class="hub-form-note">处理后请重新识别并核对文字。</p>`:''}${Array.isArray(image.ocrLines)&&image.ocrLines.length?`<details><summary>按识别行定位（请核对）</summary><div class="essay-ocr-lines">${image.ocrLines.map((line,i)=>`<button type="button" class="text-link" data-flow="essay-ocr-line" data-index="${i}">${StudyFlow.e(line.text)}</button>`).join('')}</div></details>`:''}${typeof image.ocrText==='string'?`<details><summary>查看本页原始识别结果</summary><p class="essay-page-text">${StudyFlow.e(image.ocrText)}</p></details>`:''}</figure>`;
 },
 readDraft(){
  if(!$('#essay-original'))return;const p=this.draft;p.title=$('#essay-title').value.trim();p.schoolId=$('#essay-school').value;p.kind=$('#essay-kind').value;p.prompt=$('#essay-prompt').value;p.wordLimit=$('#essay-wordlimit').value;p.originalText=$('#essay-original').value;p.textConfirmed=$('#essay-confirm').checked&&!p.originalText.includes('[辨认不清]');p.verification=p.textConfirmed?'用户对照原稿核对':'等待核对';
 },
 async upload(files){
  if(this.uploading||this.draft.firstReview)return;this.readDraft();this.uploading=true;let added=0;const errors=[];
  try{for(const file of files){if(this.draft.images.length>=12){errors.push('最多12张照片');break;}if(file.size>8*1024*1024){errors.push(file.name+' 超过8MB');continue;}$('#essay-status').textContent='正在保存照片 '+file.name+'…';try{const r=await StudySession.request('/api/attachments',{method:'POST',headers:{'Content-Type':file.type||'application/octet-stream','X-File-Name':encodeURIComponent(file.name)},body:file,credentials:'same-origin'});const data=await r.json();if(!r.ok)throw Error(data.error||'图片未保存');this.draft.images.push(data);this.draft.textConfirmed=false;if($('#essay-confirm'))$('#essay-confirm').checked=false;EssayDraft.changed(this);added++;}catch(e){errors.push(file.name+'：'+e.message);}}$('#essay-photos').innerHTML=this.imagesHTML();$('#essay-ocr-button').disabled=!this.draft.images.length;$('#essay-status').textContent=`已保存 ${added} 张照片；请保存档案以关联原稿。`+(errors.length?' '+errors.join('；'):'');}finally{this.uploading=false;EssayDraft.display(this);}
 },
 cropSelect(){
  if(this.uploading||this.ocrRunning||this.draft.firstReview)return;
  const original=this.draft.images[this.photoPage];if(!original)return;
  const dialog=document.createElement('dialog');dialog.className='essay-crop-dialog';dialog.innerHTML='<h2>框选保留区域</h2><p>在图片上拖动选择要保留的区域；也可使用按比例裁剪。</p><div class="essay-crop-surface"><img alt="拖动选择保留区域"><span class="essay-crop-selection" hidden></span></div><p class="hub-form-note" role="status">请拖动选择区域。</p><div class="toolbar"><button type="button" class="btn secondary" data-crop-cancel>取消</button><button type="button" class="btn primary" data-crop-apply disabled>应用选区</button></div>';
  const surface=dialog.querySelector('.essay-crop-surface'),img=surface.querySelector('img'),mark=surface.querySelector('span'),apply=dialog.querySelector('[data-crop-apply]');img.src=this.imageUrl(original);let start=null,selection=null;
  const position=ev=>{const r=img.getBoundingClientRect();return {x:Math.max(0,Math.min(1,(ev.clientX-r.left)/r.width)),y:Math.max(0,Math.min(1,(ev.clientY-r.top)/r.height))};};
  const draw=point=>{const x=Math.min(start.x,point.x),y=Math.min(start.y,point.y),w=Math.abs(start.x-point.x),h=Math.abs(start.y-point.y);selection={x,y,w,h};mark.hidden=false;Object.assign(mark.style,{left:(x*100)+'%',top:(y*100)+'%',width:(w*100)+'%',height:(h*100)+'%'});apply.disabled=w<0.1||h<0.1;};
  surface.addEventListener('pointerdown',ev=>{if(!img.complete||!img.naturalWidth)return;ev.preventDefault();start=position(ev);surface.setPointerCapture(ev.pointerId);draw(start);});surface.addEventListener('pointermove',ev=>{if(start)draw(position(ev));});surface.addEventListener('pointerup',ev=>{if(start){draw(position(ev));start=null;}});surface.addEventListener('pointercancel',()=>{start=null;});
  dialog.querySelector('[data-crop-cancel]').onclick=()=>dialog.close();apply.onclick=()=>{if(!selection||apply.disabled)return;const v=selection;dialog.close();if(this.draft?.images[this.photoPage]!==original){toast('当前照片已变化，请重新选择。');return;}this.editPhoto('essay-crop',[v.y*100,(1-v.x-v.w)*100,(1-v.y-v.h)*100,v.x*100]);};dialog.addEventListener('close',()=>dialog.remove(),{once:true});document.body.append(dialog);dialog.showModal();
 },
 highlightLine(index){const image=this.draft.images[this.photoPage],line=image?.ocrLines?.[index],img=$('#essay-page-image'),mark=$('.essay-ocr-highlight');if(!line||!img?.naturalWidth||!img?.naturalHeight||!mark)return;const b=line.bbox,w=img.naturalWidth,h=img.naturalHeight;Object.assign(mark.style,{left:(100*b.x0/w)+'%',top:(100*b.y0/h)+'%',width:(100*(b.x1-b.x0)/w)+'%',height:(100*(b.y1-b.y0)/h)+'%'});mark.hidden=false;img.scrollIntoView({block:'nearest',behavior:'smooth'});},
 async editPhoto(action,cropMargins=null){
  if(this.uploading||this.ocrRunning||this.draft.firstReview)return;
  const draft=this.draft,index=this.photoPage,original=draft.images[index],token=Hub.routeToken;
  if(!original)return;
  let margins=[0,0,0,0];
  if(action==='essay-crop'&&!cropMargins){
   const value=prompt('分别输入上、右、下、左要裁掉的百分比，用逗号分隔。例如 5,5,5,5','0,0,0,0');
   if(value===null)return;
   const pieces=value.split(/[,，]/).map(x=>x.trim());
   margins=pieces.map(Number);
   if(pieces.length!==4||pieces.some(x=>x==='')||margins.some(x=>!Number.isFinite(x)||x<0||x>=100)||margins[0]+margins[2]>=90||margins[1]+margins[3]>=90){toast('请输入四个有效百分比，裁剪后每边至少保留 10%。');return;}
  }
  if(cropMargins)margins=cropMargins;
  if(!confirm('处理后将替换当前页照片；原有识别文字不会自动更新，需重新识别并核对。继续？'))return;
  this.readDraft();this.uploading=true;const status=$('#essay-status');if(status)status.textContent='正在处理并保存照片…';
  try{
   const response=await StudySession.request(this.imageUrl(original),{credentials:'same-origin'});if(!response.ok)throw Error('读取照片失败');
   const bitmap=await createImageBitmap(await response.blob(),{imageOrientation:'from-image'});
   try{
    if(bitmap.width*bitmap.height>32000000)throw Error('照片分辨率过高，请先缩小后重试');
    const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');if(!ctx)throw Error('此浏览器不支持图片处理');
    if(action==='essay-rotate'){canvas.width=bitmap.height;canvas.height=bitmap.width;ctx.translate(canvas.width,0);ctx.rotate(Math.PI/2);ctx.drawImage(bitmap,0,0);}
    else{const [top,right,bottom,left]=margins,x=Math.round(bitmap.width*left/100),y=Math.round(bitmap.height*top/100),w=Math.round(bitmap.width*(100-left-right)/100),h=Math.round(bitmap.height*(100-top-bottom)/100);canvas.width=w;canvas.height=h;ctx.drawImage(bitmap,x,y,w,h,0,0,w,h);}
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',0.9));if(!blob||blob.size>8*1024*1024)throw Error('处理后的照片超过 8 MB，请先压缩后重试');
    const res=await StudySession.request('/api/attachments',{method:'POST',headers:{'Content-Type':'image/jpeg','X-File-Name':encodeURIComponent('edited-'+(original.filename||'photo')+'.jpg')},body:blob,credentials:'same-origin'}),data=await res.json();if(!res.ok)throw Error(data.error||'保存照片失败');
    if(this.draft!==draft||Hub.routeToken!==token||draft.images[index]!==original){toast('照片已上传，但页面已切换，请重新操作。');return;}
    draft.images[index]=data;draft.textConfirmed=false;EssayDraft.changed(this);if($('#essay-confirm'))$('#essay-confirm').checked=false;$('#essay-photos').innerHTML=this.imagesHTML();if($('#essay-status'))$('#essay-status').textContent='照片已处理，请重新识别并核对，然后保存档案。';
   }finally{bitmap.close();}
  }catch(e){if(this.draft===draft&&Hub.routeToken===token&&$('#essay-status'))$('#essay-status').textContent='照片处理失败：'+e.message;}
  finally{this.uploading=false;EssayDraft.display(this);}
 },
 async loadOCR(){
  if(window.Tesseract)return;if(this.ocrLoader)return this.ocrLoader;
  this.ocrLoader=new Promise((resolve,reject)=>{const s=document.createElement('script');s.src='/ocr/tesseract.min.js';s.onload=resolve;s.onerror=()=>{this.ocrLoader=null;s.remove();reject(Error('识别组件尚未加载，请重试。'));};document.head.append(s);});await this.ocrLoader;
 },
 async createOCRWorker(language){
  // Fetch and validate language data before starting the engine. Empty downloads
  // otherwise leave Tesseract 6's initialization promise pending indefinitely.
  const controller=new AbortController();this.ocrController=controller;
  await Promise.all(language.split('+').map(async code=>{const response=await fetch('/ocr/data/'+code+'.traineddata',{signal:controller.signal});if(!response.ok)throw Error('语言库加载失败，请重试。');const data=await response.arrayBuffer();if(data.byteLength<1024)throw Error('语言库下载不完整，请刷新后重试。');}));
  if(this.cancelled)throw Error('已停止识别');
  let rejectFailure;
  const failure=new Promise((_,reject)=>{rejectFailure=reject;});
  const pending=Tesseract.createWorker(language,1,{workerPath:new URL('/ocr/worker.min.js',location.href).href,corePath:new URL('/ocr/core/',location.href).href,langPath:new URL('/ocr/data',location.href).href,gzip:false,workerBlobURL:false,cacheMethod:'none',errorHandler:error=>rejectFailure(Error(String(error).slice(0,300))),logger:m=>{const node=$('#essay-ocr-progress');if(node)node.textContent='本机识别：'+({'loading tesseract core':'载入识别引擎','initializing tesseract':'初始化','initializing api':'初始化识别','loading language traineddata':'载入语言库','recognizing text':'辨认文字'}[m.status]||m.status)+(typeof m.progress==='number'?' '+Math.round(m.progress*100)+'%':'');}});
  pending.then(worker=>{if(this.cancelled)worker.terminate();},()=>{});
  return Promise.race([pending,failure]);
 },
 async ocr(){
  if(this.ocrRunning||this.draft.firstReview)return;this.readDraft();if(!this.draft.images.length){toast('请先上传照片。');return;}this.ocrRunning=true;this.cancelled=false;$('#essay-ocr-button').disabled=true;$('#essay-ocr-cancel').hidden=false;
  const previous=this.draft.originalText,parts=[];let rejectCancel;
  const cancellation=new Promise((_,reject)=>{rejectCancel=reject;});
  this.abortOCR=()=>{this.ocrController?.abort();rejectCancel(Error('已停止识别'));};
  try{await Promise.race([this.loadOCR(),cancellation]);if(this.cancelled)return;const language=$('#essay-language').value==='both'?'eng+chi_sim':'eng';this.worker=await Promise.race([this.createOCRWorker(language),cancellation]);
   for(const [i,p] of this.draft.images.entries()){if(this.cancelled)break;const controller=new AbortController();this.ocrController=controller;const response=await Promise.race([StudySession.request(this.imageUrl(p),{credentials:'same-origin',signal:controller.signal}),cancellation]);if(!response.ok)throw Error('原稿照片读取失败，请重试。');const bytes=await Promise.race([response.arrayBuffer(),cancellation]);if(this.cancelled)break;const {data}=await Promise.race([this.worker.recognize(new Uint8Array(bytes),{},{text:true,blocks:true}),cancellation]);parts.push(data.text.trim());p.ocrConfidence=data.confidence;p.ocrText=data.text;p.ocrLines=(data.blocks||[]).flatMap(b=>(b.paragraphs||[]).flatMap(par=>(par.lines||[]))).filter(line=>typeof line.text==='string'&&line.text.trim()&&line.bbox&&['x0','y0','x1','y1'].every(k=>Number.isFinite(line.bbox[k]))&&line.bbox.x1>line.bbox.x0&&line.bbox.y1>line.bbox.y0).slice(0,150).map(line=>({text:line.text.trim().slice(0,400),bbox:line.bbox}));const status=$('#essay-status');if(status)status.textContent=`已识别 ${i+1}/${this.draft.images.length} 页。`;}
   if(!this.cancelled&&parts.length){if($('#essay-photos'))$('#essay-photos').innerHTML=this.imagesHTML();this.draft.previousTranscription=previous;this.draft.originalText=parts.join('\n\n');this.draft.textConfirmed=false;this.draft.status='transcription-check';EssayDraft.changed(this);if($('#essay-original')){$('#essay-original').value=this.draft.originalText;$('#essay-confirm').checked=false;$('#essay-wordcount').textContent=WorkflowEngine.countWords(this.draft.originalText)+' words';}$('#essay-ocr-progress').textContent='识别完成，请逐字对照原图核对后勾选确认。'+(previous?'识别前的文字已保留，可点击恢复。':'');if(previous)$('#essay-ocr-progress').insertAdjacentHTML('beforeend',' <button class="text-link" data-flow="restore-transcription">恢复识别前文字</button>');}
  }catch(e){if(!this.cancelled&&$('#essay-ocr-progress'))$('#essay-ocr-progress').textContent='识别未完成：'+e.message+'。可以直接粘贴文字，照片仍已保存。';}finally{if(this.worker){const worker=this.worker;this.worker=null;try{await worker.terminate();}catch{}}this.ocrRunning=false;EssayDraft.display(this);this.abortOCR=null;this.ocrController=null;if($('#essay-ocr-button'))$('#essay-ocr-button').disabled=false;if($('#essay-ocr-cancel'))$('#essay-ocr-cancel').hidden=true;}
 },
 async save(){return EssayDraft.save(this)},
 template(){return {summary:'只评价原稿；任务缺失则说明暂评',dimensions:[['审题与内容完成度',20],['论证与逻辑',25],['结构与衔接',15],['语法与句法',20],['词汇与表达',15],['拼写、标点与格式',5]].map(([name,max])=>({name,max,score:null,reason:'结合原句给依据'})),total:null,priorities:['第一项','第二项','第三项'],sentences:[{original:'逐句复制原文，保留错误',languageIssue:'语言诊断',logicIssue:'逻辑诊断',minimalEdit:'最小必要修改',matureExpression:'成熟表达'}],paragraphs:[{index:1,role:'段落作用',chain:'主张→机制→例子→回扣',gap:'缺失环节',fix:'具体改进'}],vocabulary:[{original:'原表达',recommended:'推荐词块',meaning:'释义',condition:'使用条件',example:'例句'}],optimizedText:'优化全文',optimizedWordCount:0,nextSteps:['下次目标'],provisional:true};},
 requestText(){
  if(!this.record)throw Error('请先保存原稿。');if(this.dirty)throw Error('原稿已修改，请先保存再生成批改请求。');if(!this.record.sourceHash)throw Error('原稿版本尚未读入，请刷新批改结果后重试。');const p=this.record.payload;if(!p.originalText.trim())throw Error('请先识别或填写文字，再核对并保存。');const out={essayId:this.record.id,sourceHash:this.record.sourceHash,review:this.template()};
  return `请精批我的英语${p.kind==='translation'?'翻译 / 主观题':'作文'}，按当前对话可用的作文精批规则逐句完成，不要跳过任何句子。仅对原稿评分，保留原稿拼写和语法错误；语言无误也要说明，逻辑缺口请给具体补链方法，不把新增推理当作原文已有。先给评分、三项最优先改进，再完整逐句语言与逻辑诊断、最小修改和成熟表达，段落论证链、词块与优化全文。\n\n题目：${p.prompt||'未提供，审题项暂评'}\n字数要求：${p.wordLimit||'未提供'}\n原文是否已核对：${p.textConfirmed?'是':'否，不能计完整总分'}\n\n原稿（保留每个字）：\n${p.originalText}\n\n请同时给一个可导入网站的完整 JSON 代码块，结构如下。不要修改 essayId 与 sourceHash。sentences 的 original 合起来须完整等于原稿（只允许空白差异）。六维分数之和须等于 total；若未核对或题目不全、无法计分，则相关项与 total 为 null。不要省略任何原句，不用占位符代替批改。\n${JSON.stringify(out,null,2)}`;
 },
 async importReview(){
  if(!this.record){toast('请先保存原稿。');return;}if(this.dirty){toast('请先保存当前改动，再导入批改。');return;}const node=$('#essay-review-status');
  try{let text=$('#essay-review-json').value.trim();text=text.replace(/^```(?:json)?\s*/,'').replace(/\s*```$/,'');const obj=JSON.parse(text);if(obj.essayId!==this.record.id)throw Error('批改不属于当前档案，请核对 essayId。');if(obj.sourceHash!==this.record.sourceHash)throw Error('批改对应的原稿已变化，请按当前原稿重新批改。');await StudyFlow.request('/api/essays/review',{essayId:obj.essayId,sourceHash:obj.sourceHash,review:obj.review});await this.load(this.record.id);toast('逐句批改已归档；首次批改保留。');}catch(e){node.textContent=e instanceof SyntaxError?'JSON 格式不完整，请复制完整代码块。':e.message;}
 },
 reviewHTML(){
  const p=this.draft,r=p.latestReview||p.firstReview,history=(p.transcriptionHistory||[]).map((h,i)=>'<details class="hub-panel flow-space"><summary>校对前原稿与暂评 '+(i+1)+'</summary>'+Hub.paragraphs(h.originalText)+'<p>'+StudyFlow.e(h.firstReview?.summary||'')+'</p></details>').join('');if(!r)return history+'<section class="hub-panel flow-space flow-warm"><h2>批改结果</h2><p>待 AI 批改</p></section>';
  const e=StudyFlow.e,first=p.firstReview;return `${history}<section class="hub-panel flow-space"><div class="section-top"><div><span class="hub-kicker">原稿成绩 · 历次复评</span><h2>首次 ${first?.total??'暂评'}${first?.total!==null?'/100':''} <span class="flow-score-latest">本次 ${r.total??'暂评'}${r.total!==null?'/100':''}</span></h2><p>${e(r.reviewer||'导入批改')} · ${r.reviewedAt?Hub.dateText(r.reviewedAt,true):''} · 共${p.reviews?.length||1}次</p></div><button class="btn secondary no-print" data-flow="export-essay-review">导出完整批改</button></div><p>${e(r.summary)}</p><div class="flow-config-table"><table><thead><tr><th>评分维度</th><th>原稿得分</th><th>依据</th></tr></thead><tbody>${r.dimensions.map(d=>`<tr><td>${e(d.name)}</td><td>${d.score??'暂评'}/${d.max}</td><td>${e(d.reason)}</td></tr>`).join('')}</tbody></table></div><div class="toolbar no-print"><button class="btn secondary" data-flow="duplicate-essay">基于原稿继续修改</button><button class="btn secondary" data-flow="essay-plan">将首项建议加入今日任务</button><button class="btn secondary" data-flow="essay-ai-practice">按首项建议准备专项题</button><a class="btn secondary" href="#saved">打开学习档案</a><a class="btn secondary" href="#mistakes">查看错题库</a></div><h3>最先改的三项</h3><ol>${r.priorities.map(x=>`<li>${e(typeof x==='string'?x:JSON.stringify(x))}</li>`).join('')}</ol><h3>完整逐句精批</h3><div class="flow-sentence-list">${r.sentences.map((s,i)=>`<article><div class="hub-kicker">SENTENCE ${i+1}</div><blockquote>${e(s.original)}</blockquote><dl><dt>语言诊断</dt><dd>${e(s.languageIssue)}</dd><dt>逻辑诊断</dt><dd>${e(s.logicIssue)}</dd><dt>最小修改</dt><dd class="en">${e(s.minimalEdit)}</dd><dt>成熟表达</dt><dd class="en">${e(s.matureExpression)}</dd></dl></article>`).join('')}</div><h3>段落论证与衔接</h3>${r.paragraphs.map(s=>`<article class="flow-paragraph-note">${typeof s==='string'?Hub.paragraphs(s):Object.entries(s).map(([k,v])=>`<p><b>${e({index:'段落',role:'作用',chain:'论证链',gap:'缺口',fix:'补链建议'}[k]||k)}</b> ${e(v)}</p>`).join('')}</article>`).join('')}<h3>可迁移词块</h3><div class="flow-config-table"><table><thead><tr><th>原表达 / 推荐</th><th>意义与条件</th><th>例句</th></tr></thead><tbody>${r.vocabulary.map(v=>`<tr><td>${e(v.original)} → ${e(v.recommended)}</td><td>${e(v.meaning)}<br>${e(v.condition)}</td><td class="en">${e(v.example)}</td></tr>`).join('')}</tbody></table></div><h3>优化全文</h3><div class="english-copy flow-optimized">${Hub.paragraphs(r.optimizedText)}</div>${r.nextSteps?.length?'<h3>下一篇目标</h3><ul>'+r.nextSteps.map(x=>'<li>'+e(x)+'</li>').join('')+'</ul>':''}${p.reviews?.length>1?`<details class="flow-space"><summary>查看历次批改记录（首次保留）</summary>${p.reviews.map((v,i)=>`<article class="flow-paragraph-note"><h4>第${i+1}次 · ${v.total??'暂评'}${v.total!==null?'/100':''}</h4><p>${e(v.reviewer)} · ${Hub.dateText(v.reviewedAt,true)}</p><p>${e(v.summary)}</p></article>`).join('')}</details>`:''}</section>`;
 },
 async search(){
  if(!$('#essay-records'))return;try{const q=$('#essay-query')?.value.trim(),r=await Hub.api('?kind=essay'+(q?'&q='+encodeURIComponent(q):''));if(!$('#essay-records'))return;$('#essay-records').innerHTML=r.records.length?`<div class="record-list">${r.records.map(x=>`<article class="record-row"><span class="hub-record-kind">原稿</span><div class="record-detail"><h3>${StudyFlow.e(x.title)}</h3><p>${StudyFlow.e(Hub.schoolById(x.schoolId)?.short||'')} · ${Hub.dateText(x.updatedAt,true)}</p></div><a class="btn secondary" href="#essay/${StudyFlow.e(x.id)}">打开 ↗</a></article>`).join('')}</div>`:'<div class="hub-empty">保存原稿后，照片、核对状态和批改会在这里留下记录。</div>';}catch(e){if($('#essay-records'))$('#essay-records').textContent=e.message;}
 },
 async click(action,b){
  if(action==='essay-prev'||action==='essay-next'){
   this.photoPage+=action==='essay-prev'?-1:1;
   $('#essay-photos').innerHTML=this.imagesHTML();
   const control=$('#essay-photos').querySelector('[data-flow="'+action+'"]');
   if(control&&!control.disabled)control.focus();else $('#essay-photos').querySelector('a')?.focus();
  }
  if(action==='essay-crop-select')this.cropSelect();if(action==='essay-ocr-line')this.highlightLine(Number(b.dataset.index));
  if(action==='essay-rotate'||action==='essay-crop')await this.editPhoto(action);
  if(action==='essay-gallery')$('#essay-photo-files').click();if(action==='essay-camera')$('#essay-camera-file').click();if(action==='ocr-essay')await this.ocr();
  if(action==='cancel-ocr'){this.cancelled=true;this.abortOCR?.();if($('#essay-ocr-progress'))$('#essay-ocr-progress').textContent='已停止识别；原有文字保留。';}
  if(action==='save-essay')await this.save();if(action==='search-essays')await this.search();if(action==='refresh-essay'){if(this.dirty){toast('请先保存改动，再刷新。');return;}await this.load(this.record.id);}
  if(action==='new-essay'){if(this.dirty){toast('当前有未保存的原稿，请先保存。');return;}this.draft=null;this.record=null;navigate('writing');}
  if(action==='essay-ai-practice'){if(this.dirty||!this.record){toast('请先保存当前档案。');return;}const priority=(this.draft.latestReview||this.draft.firstReview)?.priorities?.[0];if(typeof priority!=='string'||!priority.trim()){toast('暂无可用的文字建议。');return;}AIStudio.prepareReview({focus:priority,topic:'英语写作表达训练',type:'writing'});}
  if(action==='essay-plan'){if(this.dirty||!this.record){toast('请先保存当前档案。');return;}const priority=(this.draft.latestReview||this.draft.firstReview)?.priorities?.[0];if(typeof priority!=='string'||!priority.trim()){toast('暂无可用于任务的文字建议。');return;}ReportPractice.suggestion={title:('作文复习 · '+priority).slice(0,200),minutes:15};navigate('today');}
  if(action==='duplicate-essay'||action==='fork-essay')EssayDraft.separate(this)
  if(action==='download-essay'||action==='raw-essay')EssayDraft.exported(this,action==='raw-essay')
  if(action==='remove-essay-image'){if(this.ocrRunning||this.draft.firstReview)return;this.readDraft();this.draft.images.splice(Number(b.dataset.index),1);$('#essay-confirm').checked=false;this.draft.textConfirmed=false;EssayDraft.changed(this);$('#essay-photos').innerHTML=this.imagesHTML();$('#essay-ocr-button').disabled=!this.draft.images.length;}
  if(action==='restore-transcription'){this.draft.originalText=this.draft.previousTranscription||'';$('#essay-original').value=this.draft.originalText;$('#essay-wordcount').textContent=WorkflowEngine.countWords(this.draft.originalText)+' words';$('#essay-confirm').checked=false;this.draft.textConfirmed=false;EssayDraft.changed(this);}
  if(['copy-essay-request','export-essay','show-essay-request'].includes(action)){try{const text=this.requestText();if(action==='copy-essay-request'){if(!await StudyFlow.copy(text)){$('#essay-request').hidden=false;$('#essay-request').value=text;}}if(action==='show-essay-request'){$('#essay-request').hidden=false;$('#essay-request').value=text;}if(action==='export-essay')Hub.download('作文批改请求_'+this.record.id+'.md',text,'text/markdown;charset=utf-8');}catch(e){toast(e.message);}}
  if(action==='import-essay-review')await this.importReview();if(action==='review-json-file')$('#essay-review-file').click();if(action==='export-essay-review')Hub.download('作文精批_'+this.record.id+'.json',JSON.stringify({essayId:this.record.id,sourceHash:this.record.sourceHash,originalText:this.draft.originalText,firstReview:this.draft.firstReview,reviews:this.draft.reviews,transcriptionHistory:this.draft.transcriptionHistory||[]},null,2));
 },
 change(event){const el=event.target;if(el.id==='essay-photo-files'||el.id==='essay-camera-file'){this.upload([...el.files]);el.value='';}if(el.id==='essay-review-file'){const f=el.files[0];if(f){if(f.size>750000){toast('批改文件过大。');return;}f.text().then(t=>{$('#essay-review-json').value=t;});}el.value='';}if(el.closest('.flow-essay-columns')&&el.id!=='essay-language'&&!el.type.includes('file')){this.readDraft();EssayDraft.changed(this);}},
 input(event){const el=event.target;if(el.closest('.flow-essay-columns')&&el.id!=='essay-language'){this.dirty=true;if(el.id==='essay-original'){$('#essay-wordcount').textContent=WorkflowEngine.countWords(el.value)+' words';if(!this.draft.firstReview||this.draft.firstReview.total===null&&!this.draft.textConfirmed)$('#essay-confirm').checked=false;}this.readDraft();EssayDraft.changed(this);}},
};
