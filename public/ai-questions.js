/* AI 专题出题 + 个人题库（组卷工作台扩展）
 * Loaded after difficulty-ui.js, before app.js. Wraps TierStudio.init/render so
 * the feature lives inside the existing 组卷 page without forking its logic.
 * All model calls go to /api/ai-questions on the server; the API key never
 * reaches the browser. Generated items are only kept after the user confirms,
 * then stored through /api/question-bank (owner-scoped D1 rows). */
'use strict';

const aiSubmissionTimeoutMs=225000;
const aiReconciliationTimeoutMs=235000;

const englishAITypes = [
  ['reading','英语阅读',[3,4,5]], ['cloze','完形填空',[5,8,10]], ['gap-seven','七选五',[1]],
  ['literary','英语文学与文化常识',[1,3,5]], ['writing','作文',[1,2]], ['correction','改错',[1,3,5]],
  ['zh-en','中翻英',[1,2]], ['en-zh','英翻中',[1,2]], ['mc','词汇语法',[3,5,10]],
].map(([id,label,counts])=>({id,label,counts}));
const newAITypes = {"语文":[{"id":"cn-mc","label":"语文单项选择","counts":[1,3,5,10]},{"id":"cn-multiple","label":"语文多项选择","counts":[1,3,5,10]},{"id":"cn-indefinite","label":"语文不定项选择","counts":[1,3,5,10]},{"id":"cn-subjective","label":"语文主观题（独立材料与简答）","counts":[1,2,3,5]},{"id":"cn-modern","label":"现代文阅读（简答）","counts":[2,3,4]},{"id":"cn-classical","label":"文言文阅读（理解与翻译）","counts":[2,3,4]},{"id":"cn-poem","label":"古诗词鉴赏（简答）","counts":[1,2,3]},{"id":"cn-language","label":"语言文字运用（单选）","counts":[3,5,10]},{"id":"cn-literary","label":"文学文化常识（单选）","counts":[3,5,10]},{"id":"cn-writing","label":"语文作文","counts":[1,2]}],"数学":[{"id":"math-multiple","label":"数学多项选择","counts":[1,3,5,10]},{"id":"math-indefinite","label":"数学不定项选择","counts":[1,3,5,10]},{"id":"math-mc","label":"数学单项选择","counts":[3,5,10]},{"id":"math-fill","label":"数学填空","counts":[3,5,10]},{"id":"math-solution","label":"数学综合大题与证明","counts":[1,2,3,5]}]};
const AIStudio = {
  data: null,
  state: {
    ready: null,
    status: null,
    active: false,
    previewMode: 'practice',
    progressTimer: null,
    progressWatch: null,
    generation: null,
    progress: null,
    formDraft: null,
    formOwner: null,
    busy: false,
    error: '',
    notice: '',
    items: [],
    selected: new Set(),
    lastRequest: null,
    request: null,
    bank: [],
    bankLoaded: false,
    bankBusy: false,
    bankTier: "",
    requestId: null,
    requestKey: null,
    cooldownUntil: 0,
    cooldownTimer: null,
  },

  init(data) {
    this.data = data;
    document.addEventListener('click', (event) => this.click(event));
    document.addEventListener('submit', (event) => {
      if (event.target.id === 'ai-form') {
        event.preventDefault();
        this.generate();
      }
    });
    document.addEventListener('input', event=>{if(event.target.closest('#ai-form'))this.captureForm();});
    document.addEventListener('change', (event) => {
      if(event.target.closest('#ai-form'))this.captureForm();
      if(event.target.id==='ai-bank-difficulty'){this.state.bankTier=event.target.value;this.renderBank();return;}
      const box = event.target.closest('[data-ai-select]');
      if (box) {
        const id = box.dataset.aiSelect;
        if (box.checked) this.state.selected.add(id);
        else this.state.selected.delete(id);
        this.renderCount();
      }
    });
  },

  attach() {
    const owner=typeof PublicApp!=='undefined'?PublicApp.session?.userId||'':'';
    if(this.state.generation && this.state.generation.owner!==owner){
      this.stopProgress();
      Object.assign(this.state,{generation:null,busy:false,requestId:null,requestKey:null,progress:null,notice:''});
    }
    if(this.state.formOwner!==null&&this.state.formOwner!==owner){this.state.formDraft=null;this.state.formOwner=null;this.state.notice='';}
    const screen = document.getElementById('screen');
    const form = document.getElementById('tier-form');
    if (!screen || !form || !owner) return;
    const tabs = screen.querySelector('.flow-tabs');
    if (tabs && !tabs.querySelector('[data-ai-action="tab"]')) {
      tabs.insertAdjacentHTML('beforeend', '<button type="button" data-ai-action="tab">AI 专题出题</button>');
    }
    const query=new URLSearchParams(location.search);
    if(query.has('aiStudio')||query.has('bankItem')||query.has('scheduledQuestion')){
      this.state.active=true;
      if(query.has('bankItem'))this.state.bankTier='';
    }
    if (!document.getElementById('ai-studio')) {
      form.insertAdjacentHTML('afterend', this.shell());
      this.bindPanel();
      this.restoreForm();
      this.renderPreview();
      this.renderBank();
      this.setStatus(this.state.notice);
      if(typeof AIGenerationRecovery!=='undefined')AIGenerationRecovery.attach();
      if(this.state.status)this.applyStatus();
    }
    this.applyVisibility();
    if (!this.state.bankLoaded && !this.state.bankBusy) this.loadBank();
    if (this.state.status === null) this.loadStatus();
    const scheduled=query.get('scheduledQuestion');
    if(scheduled&&/^scheduled-[a-f0-9-]{36}$/.test(scheduled)){
      query.delete('scheduledQuestion');
      history.replaceState(null,'',location.pathname+(query.size?'?'+query:'')+location.hash);
      void this.openScheduled(scheduled);
    }

  },

  async openScheduled(requestId){
    const panel=document.getElementById('ai-studio');
    this.setStatus('正在读取定时出题结果…');
    try{
      const result=await this.request('/api/ai-questions?'+new URLSearchParams({requestId,result:'1'}));
      if(!panel?.isConnected)return;
      if(result.progress?.stage!=='complete'||!Array.isArray(result.items))throw Error('定时出题结果暂不可用。');
      this.state.items=result.items;
      this.state.meta=result;
      this.state.selected=new Set(result.items.map(item=>item.id));
      this.state.previewMode='practice';
      this.renderPreview();
      this.setStatus('已读取定时出题结果。核对后可保存到我的题库。');
      document.getElementById('ai-preview')?.scrollIntoView({block:'start'});
    }catch(e){if(panel?.isConnected)this.setStatus(e.message);}
  },

  shell() {
    return `<section id="ai-studio" class="hub-panel ai-studio" hidden>
      <div class="page-heading page-heading--split ai-studio-head">
        <div><span class="hub-kicker">组卷 · AI 专题出题</span><h2>按科目与主题生成，核对后存入个人题库</h2>
        <p class="hub-form-note">生成内容标注“AI 生成 · 待审核”。</p></div>
        <span class="mode-note" id="ai-ready">检查模型配置…</span>
      </div>
      <div id="ai-unavailable" class="notice" hidden></div>
      <form id="ai-form" class="ai-form">
        <div class="form-block-head"><span class="form-step">01</span><h2>范围</h2></div>
        <div class="tier-header-grid">
          <label>训练预设<select id="ai-preset"><option>自定义</option><option>北大日语方向 · 国别口试模拟</option><option>日本文学比较</option><option>专八难度英语阅读</option></select></label>
          <label>科目<select id="ai-subject" name="subject">
            <option value="英语">英语</option>
            <option value="语文">语文</option>
            <option value="数学">数学</option>
            <option value="日本国别">日本国别</option>
            <option value="文学口试">文学口试</option>
          </select></label>
          <label>主题<input id="ai-topic" name="topic" maxlength="60" placeholder="如：科技与社会；物哀；日本教育" required></label>
          <label>难度<select id="ai-difficulty" name="difficulty"><option>基础</option><option selected>进阶</option><option>挑战</option></select></label>
          <label>题型<select id="ai-type" name="type"></select></label>
          <label>数量<select id="ai-count" name="count"></select></label>
          <label>重点考查<input name="focus" maxlength="100" placeholder="如：用文本细节比较两部作品"></label>
          <label id="ai-length" hidden>目标词数<select name="words"><option value="">按难度推荐</option><option>350–500</option><option>550–800</option><option>800–1000</option></select></label>
          <label>限时（分钟）<input id="ai-minutes" name="minutes" type="number" min="5" max="240" value="40"></label>
        </div>
        <div class="studio-actions">
          <button class="btn primary" type="submit" id="ai-generate">生成题目</button>
          <span class="hub-form-note" id="ai-status" role="status"></span>
        </div>
        <p class="hub-form-note" id="ai-limits"></p>
      </form>
      <section id="ai-recovery" class="notice" hidden><p data-ai-recovery-label></p><div class="studio-actions"><button type="button" class="btn secondary" data-ai-action="recover">读取上次任务</button><button type="button" class="btn secondary" data-ai-action="forget-recovery">清除本机恢复入口</button></div><p data-ai-recovery-status role="status"></p></section>
      <div id="ai-error" class="notice" role="alert" hidden></div>
      <div id="ai-preview"></div>
      <div class="form-block-head section-gap"><span class="form-step">02</span><h2>我的题库与组卷</h2></div>
      <div id="ai-bank"></div>
    </section>`;
  },

  bindPanel() {
    const panel = document.getElementById('ai-studio');
    if (!panel) return;
    const subject = panel.querySelector('#ai-subject');
    subject.addEventListener('change', () => {
      this.state.request = null;
      this.renderTypeOptions();
      this.captureForm();this.renderBank();
    });
    panel.querySelector('#ai-preset').onchange = event => {
      const profiles = [
        null, ['文学口试','日本社会与人口结构','模拟国别面试，考查政策分析与反例回应'],
        ['文学口试','《雪国》与《源氏物语》','比较叙述视角与物哀，引用具体场景'],
        ['英语','城市发展与公共政策','专八难度，考查论证结构、词义与隐含态度']
      ];
      const preset = profiles[event.target.selectedIndex];
      if (!preset) return;
      subject.value = preset[0];
      panel.querySelector('#ai-topic').value = preset[1];
      panel.querySelector('[name=focus]').value = preset[2];
      this.renderTypeOptions();
      if(event.target.selectedIndex===3){panel.querySelector('#ai-type').value='reading';panel.querySelector('#ai-difficulty').value='挑战';this.renderCountOptions();}
      this.captureForm();this.renderBank();
    };
    const type = panel.querySelector('#ai-type');
    type.addEventListener('change', () => {this.renderCountOptions();this.captureForm();});
    this.renderTypeOptions();
  },

  captureForm() {
    const form=document.getElementById('ai-form');
    if(!form)return;
    this.state.formDraft=Object.fromEntries(new FormData(form).entries());this.state.formOwner=typeof PublicApp!=='undefined'?PublicApp.session?.userId||'':'';
  },

  restoreForm() {
    const draft=this.state.formDraft,form=document.getElementById('ai-form');
    if(!draft||!form)return;
    const set=(name,value)=>{const field=form.elements.namedItem(name);if(field&&value!==undefined)field.value=value;};
    set('subject',draft.subject);this.renderTypeOptions();set('type',draft.type);this.renderCountOptions();
    for(const name of ['topic','difficulty','count','focus','words','minutes'])set(name,draft[name]);
  },

  prepareReview({focus,topic,type='correction'}) {
    if(this.state.busy){toast('出题任务正在进行，请完成后再新建专项。');return false;}
    const suggestion=String(focus||'').trim();if(!suggestion){toast('没有可用于练习的文字建议。');return false;}
    if(this.state.formDraft&&(this.state.formDraft.topic||this.state.formDraft.focus)&&!confirm('当前 AI 出题配置会被新的专项草稿替换。继续？'))return false;
    this.state.formDraft={subject:'英语',type: type==='writing'?'writing':'correction',topic:String(topic||'语言表达专项').trim().slice(0,60),focus:suggestion.slice(0,100),difficulty:'进阶',count:'1',minutes:'15'};
    this.state.formOwner=typeof PublicApp!=='undefined'?PublicApp.session?.userId||'':'';
    this.state.active=true;this.state.notice='已带入一条改进建议，请核对或删除涉及隐私的内容；只有点击生成后才会发送给出题服务。';
    navigate('studio');return true;
  },

  readyPayload() {
    return this.state.status;
  },

  renderTypeOptions() {
    const subjectEl = document.getElementById('ai-subject');
    const typeEl = document.getElementById('ai-type');
    if (!subjectEl || !typeEl) return;
    const subjects = this.state.status?.subjects || [
      { id: '英语', types: englishAITypes },
      ...Object.entries(newAITypes).map(([id,types])=>({id,types})),
      { id: '日本国别', types: [{ id: 'mc', label: '日本国别：单项选择', counts: [3, 5, 10] }] },
      { id: '文学口试', types: [{ id: 'oral', label: '文学口试：问答与追问', counts: [1, 2, 3] }] },
    ];
    const entry = subjects.find((item) => item.id === subjectEl.value) || subjects[0];
    typeEl.innerHTML = entry.types.map((item) => `<option value="${this.escape(item.id)}">${this.escape(item.label)}</option>`).join('');
    this.renderCountOptions();
  },

  renderCountOptions() {
    const length = document.getElementById('ai-length');
    if(length) length.hidden = document.getElementById('ai-type')?.value !== 'reading';
    const typeEl = document.getElementById('ai-type');
    const countEl = document.getElementById('ai-count');
    if (!typeEl || !countEl) return;
    const subjectEl = document.getElementById('ai-subject');
    const subject = (this.state.status?.subjects || []).find((item) => item.id === subjectEl.value);
    const type = subject?.types.find((item) => item.id === typeEl.value);
    const options = type?.counts || (subjectEl.value==='英语'?englishAITypes:newAITypes[subjectEl.value])?.find(t=>t.id===typeEl.value)?.counts || (typeEl.value === 'reading' ? [3, 4, 5] : typeEl.value === 'oral' ? [1, 2, 3] : [3, 5, 10]);
    countEl.innerHTML = options.map((n) => `<option value="${n}">${n} ${typeEl.value==='gap-seven'?'篇':'题'}</option>`).join('');
  },

  async loadStatus() {
    try {
      const response = await this.request('/api/ai-questions', { method: 'GET', timeout: 20000 });
      this.state.status = response;
    } catch (error) {
      this.state.status = { ready: false, message: error.message };
    }
    this.applyStatus();
  },

  applyStatus() {
    const badge = document.getElementById('ai-ready');
    if (badge) {
      badge.textContent = this.state.status.ready ? '模型已就绪' : '模型未配置';
      badge.classList.toggle('flow-warning', !this.state.status.ready);
    }
    const notice = document.getElementById('ai-unavailable');
    if (notice) {
      notice.hidden = !!this.state.status.ready;
      notice.textContent = this.state.status.ready ? '' : this.state.status.message || '模型未配置，生成按钮暂不可用。';
    }
    const button = document.getElementById('ai-generate');
    if (button) button.disabled = this.state.busy || Date.now()<this.state.cooldownUntil || !this.state.status.ready;
    const limits = this.state.status.limits;
    const limitText = document.getElementById('ai-limits');
    if (limitText && limits) {
      limitText.textContent = `服务端限制：每 ${Math.round(limits.windowSeconds / 60)} 分钟最多 ${limits.maxPerWindow} 次，每天最多 ${limits.maxPerDay} 次模型调用（出题与审题分别计次），单次最多 ${limits.maxCountPerRequest} 题。`;
    }
    this.captureForm();this.restoreForm();
  },

  async loadBank() {
    this.state.bankBusy = true;
    try {
      const response = await this.request('/api/question-bank', { method: 'GET', timeout: 20000 });
      this.state.bank = (response.items || []).filter((entry) => entry.item);
      this.state.bankLoaded = true;
    } catch (error) {
      this.state.bankError = error.message;
      this.state.bankLoaded = true;
    } finally {
      this.state.bankBusy = false;
      this.renderBank();
    }
  },

  async generate() {
    if (this.state.busy || Date.now() < (this.state.cooldownUntil || 0)) return;
    const form = new FormData(document.getElementById('ai-form'));
    const minutes = Math.min(240, Math.max(5, Number(form.get('minutes')) || 40));
    const payload = {
      subject: form.get('subject'),
      topic: String(form.get('topic') || '').trim(),
      difficulty: form.get('difficulty'),
      type: form.get('type'),
      count: Number(form.get('count')),
      focus: form.get('focus') || '', words: form.get('type') === 'reading' ? form.get('words') : '',
    };
    if (!payload.topic) {
      this.showError('请先填写主题。');
      return;
    }
    this.captureForm();
    this.state.lastRequest = { ...payload, minutes };
    this.state.requestMinutes = minutes;
    const requestKey = this.generationKey(payload);
    const saved = typeof AIGenerationRecovery!=='undefined' ? AIGenerationRecovery.read() : null;
    const id = this.state.requestKey===requestKey && this.state.requestId ||
      (saved && saved.pending!==false && this.generationKey(saved.config)===requestKey ? saved.id : null);
    if(id){
      // The previous POST may have reached the model; never resubmit it to check.
      this.resumeGeneration(id,requestKey);
      return;
    }
    const generation = this.beginGeneration(crypto.randomUUID(),requestKey);
    if(typeof AIGenerationRecovery!=='undefined'){
      AIGenerationRecovery.remember(generation.id,{...payload,minutes});
      AIGenerationRecovery.attach();
    }
    generation.postPending=true;
    this.watchProgress(generation);
    try {
      const response = await this.request('/api/ai-questions',{
        method:'POST',body:{...payload,requestId:generation.id},timeout:aiSubmissionTimeoutMs,
      });
      generation.postPending=false;
      if(!this.isCurrentGeneration(generation))return;
      if(!this.acceptGeneration(generation,response,false))this.checkAfterDisconnect(generation);
    } catch(error){
      generation.postPending=false;
      if(!this.isCurrentGeneration(generation))return;
      const progress=error.data?.progress;
      const retryAfter=Number(error.data?.retryAfterSeconds);
      // A transport/gateway failure does not establish that the server stopped.
      // An explicit server rejection or a failed job does.
      if(progress?.stage==='failed'||(error.status>=400&&error.status<500&&!(error.status===409&&retryAfter>0))){
        this.failGeneration(generation,error.message,progress);
        if(error.status===429)this.startCooldown(Number.isFinite(retryAfter)&&retryAfter>0?retryAfter:30);
      }else{
        this.checkAfterDisconnect(generation);
      }
    }
  },

  generationKey(payload){
    return JSON.stringify([payload.subject,payload.topic,payload.difficulty,payload.type,Number(payload.count),payload.focus||'',payload.words||'']);
  },

  generationOwner(){
    return typeof PublicApp!=='undefined'?PublicApp.session?.userId||'':'';
  },

  beginGeneration(id,key){
    // The reconciliation window is bounded even if the submission never replies.
    const generation={id,owner:this.generationOwner(),deadline:Date.now()+aiReconciliationTimeoutMs};
    Object.assign(this.state,{generation,requestId:id,requestKey:key,busy:true,progress:null,notice:'正在提交出题请求…'});
    this.showError('');
    this.syncGenerationButton();
    this.setStatus(this.state.notice);
    return generation;
  },

  isCurrentGeneration(generation){
    return this.state.generation===generation&&generation.owner===this.generationOwner();
  },

  syncGenerationButton(){
    const button=document.getElementById('ai-generate');
    if(!button||Date.now()<this.state.cooldownUntil)return;
    button.disabled=this.state.busy||!this.state.status?.ready;
    button.textContent=this.state.busy?'生成中…':'生成题目';
  },

  resumeGeneration(id,key){
    if(this.state.busy)return;
    const generation=this.beginGeneration(id,key);
    this.checkAfterDisconnect(generation);
  },

  checkAfterDisconnect(generation){
    this.state.notice='正在核对原出题任务，不会重新调用模型…';
    this.setStatus(this.state.notice);
    this.watchProgress(generation,0);
  },

  endGeneration(generation,settled){
    this.stopProgress();
    Object.assign(this.state,{generation:null,busy:false});
    if(settled){
      Object.assign(this.state,{requestId:null,requestKey:null});
      if(typeof AIGenerationRecovery!=='undefined')AIGenerationRecovery.settle(generation.id);
    }
    this.syncGenerationButton();
    this.setStatus(this.state.notice);
    this.renderPreview();
  },

  acceptGeneration(generation,response,recovered){
    if(!Array.isArray(response.items)||!response.items.length)return false;
    this.state.items=response.items;
    this.state.selected=new Set(response.items.map(item=>item.id));
    this.state.previewMode='practice';
    this.state.meta=response;
    this.state.progress=response.progress||this.state.progress;
    const details=this.progressText(this.state.progress);
    const cost=typeof AIGenerationRecovery!=='undefined'?AIGenerationRecovery.costText(this.state.progress):'';
    const quota=response.quota?' · 本时段剩余 '+response.quota.remaining+' 批':'';
    const elapsed=Number.isFinite(response.elapsedMs)?' · '+(response.elapsedMs/1000).toFixed(1)+' 秒':'';
    const count=response.items.reduce((n,item)=>n+item.questions.length,0);
    this.state.notice=(recovered?'已取回 ':'已生成 ')+count+' 题 · '+response.model+elapsed+' · 待审核'+quota+details+(cost?' · '+cost:'');
    this.showError('');
    this.endGeneration(generation,true);
    return true;
  },

  failGeneration(generation,message,progress){
    this.state.progress=progress||this.state.progress;
    this.state.notice='出题未完成';
    this.showError(message+this.progressText(this.state.progress)+'；已保留出题设置。',true);
    this.endGeneration(generation,true);
  },

  pauseGeneration(generation,message){
    this.state.notice='暂未取回出题结果';
    this.showError(message+' 可点「读取上次任务」继续核对，不会重新调用模型。');
    this.endGeneration(generation,false);
  },

  startCooldown(seconds) {
    if (this.state.cooldownTimer) clearInterval(this.state.cooldownTimer);
    const until = Date.now() + Math.max(1, seconds) * 1000;
    this.state.cooldownUntil = until;
    const button = document.getElementById('ai-generate');
    const tick = () => {
      const left = Math.max(0, Math.ceil((until - Date.now()) / 1000));
      if (left > 0) {
        if (button) {
          button.disabled = true;
          button.textContent = `限流中 ${left}s`;
        }
        this.setStatus(`${left} 秒后可重试`);
        return;
      }
      clearInterval(this.state.cooldownTimer);
      this.state.cooldownTimer = null;
      this.state.cooldownUntil = 0;
      if (button) {
        button.disabled = !(this.state.status?.ready);
        button.textContent = '生成题目';
      }
      this.setStatus('限制已解除，可以重新生成。');
    };
    tick();
    this.state.cooldownTimer = setInterval(tick, 1000);
  },

  async saveSelected() {
    const items = this.state.items.filter((item) => this.state.selected.has(item.id));
    if (!items.length) {
      this.showError('请至少选择一组题目。');
      return null;
    }
    this.state.bankBusy = true;
    this.setStatus('正在保存到个人题库…');
    try {
      await this.request('/api/question-bank', { method: 'POST', body: { items }, timeout: 30000 });
      this.state.notice = `已保存 ${items.length} 组到我的题库（待审核）。`;
      this.state.bankLoaded = false;
      await this.loadBank();
      this.showError('');
      return items;
    } catch (error) {
      this.showError(error.message);
      return null;
    } finally {
      this.state.bankBusy = false;
      this.renderPreview();
      this.setStatus(this.state.notice);
    }
  },

  async compose(source) {
    const subjectEl = document.getElementById('ai-subject');
    const fresh = this.state.items.filter(item=>this.state.selected.has(item.id));
    const subject = (source==='ai'?fresh[0]?.subject:subjectEl?.value) || '英语';
    const bank = this.state.bank.filter(({item})=>item.subject===subject&&(!this.state.bankTier||item.difficulty===this.state.bankTier)).map(({item})=>item);
    let items = [];
    if (source === 'ai') {
      items = fresh;
    } else if (source === 'bank') {
      items = bank;
    } else {
      const matching = fresh.filter(item=>item.subject===subject&&(!this.state.bankTier||item.difficulty===this.state.bankTier));
      const seen = new Set(matching.map(item=>item.id));
      items = [...matching,...bank.filter(item=>!seen.has(item.id))];
    }
    items = this.uniqueItems(items);
    if (!items.length) {
      this.showError('当前没有可组卷的题目。请先生成并保存，或在“我的题库”中保存题目。');
      return;
    }
    const minutes = Math.min(240, Math.max(5, Number(document.getElementById('ai-minutes')?.value) || 40));
    try {
      const packet = subject === '文学口试' ? this.oralPacket(items, minutes) : this.writtenPacket(items, subject, minutes);
      await Hub.createPacket(packet);
    } catch (error) {
      this.showError(error.message);
    }
  },

  uniqueItems(items) {
    const seen=new Set(), norm=s=>String(s||'').normalize('NFKC').toLowerCase().replace(/\s+/gu,'').replace(/(?<=[\p{L}])[。.!?！？，,;；]+$/u,'');
    return items.filter(item=>{
      const key=item.subject==='数学'?s=>String(s||'').normalize('NFKC').replace(/\s+/gu,''):norm;
      const keys=[item.id,...(item.questions||[]).map(q=>JSON.stringify([norm(item.text),key(q.stem),(q.options||[]).map(key).sort()]))];
      if(item.text&&['reading','cloze','gap-seven','cn-modern','cn-classical','cn-poem','zh-en','en-zh'].includes(item.section))keys.push('material:'+norm(item.text));
      if(keys.some(k=>seen.has(k)))return false;
      keys.forEach(k=>seen.add(k));return true;
    });
  },

  writtenPacket(items, subject, minutes) {
    let sequence = 0;
    const blocks = items.map(item=>{
      const translation=['zh-en','en-zh'].includes(item.section);
      const questions=item.questions.map(q=>({...this.question(q,item),id:++sequence}));
      let passage=translation?'':item.text;
      if(item.section==='cloze'){
        passage=passage.replace(/\[(\d+)\]/g,(match,number)=>`[${questions[Number(number)-1].id}]`);
        questions.forEach(q=>{
          q.stem='Choose the best expression for blank '+q.id+'.';
          q.stemHtml=Hub.e(q.stem);
        });
      }
      return {
        kind:item.section,title:item.title,text:passage,
        paragraphs:passage?passage.split(/\n\s*\n/):[],
        source:item.sourceNote,sourceUrl:'',note:'AI 生成 · 待审核',questions,
      };
    });
    const total = sequence;
    if (!total || total > 100) throw Error('AI 题目数量须为 1 至 100 题。');
    let assigned = 0;
    for (const block of blocks) {
      for (const question of block.questions) {
        question.points = Math.floor(100 / total) + (++assigned <= 100 % total ? 1 : 0);
      }
    }
    const school = Hub.schoolById(Hub.school);
    const packet = {
      schema: 2,
      kind: 'written',
      subject,
      schoolId: Hub.school,
      schoolName: (school?.name || '') + ' · ' + (school?.track || ''),
      title: (school?.short || '训练') + ' · '+subject+' · AI 专题 · ' + (document.getElementById('ai-topic')?.value || ''),
      createdAt: new Date().toISOString(),
      minutes,
      count: total,
      totalPoints: 100,
      config: { schema: 'ai-topic-v1', schoolId: Hub.school, subject, minutes, count: total, topic: document.getElementById('ai-topic')?.value || '' },
      difficultyVersion: 'ai-topic-v1',
      blocks,
      note: '本卷题目由 AI 生成，标注“待审核”，不代表官方真题或已审核题源；解析与答案请自行核对。多选和不定项按完全正确计分，不计部分分；主观题可参照解析自评。',
    };
    WorkflowEngine.validatePacket(packet);
    return packet;
  },

  question(question,item) {
    const base={
      stem:question.stem,analysis:question.analysis,tag:question.tag,sourceId:question.id,
      stemHtml:Hub.e(question.stem),analysisHtml:Hub.e(question.analysis),
      ...(question.evidence?.length?{evidence:question.evidence}:{}),
    };
    switch(item.section){
      case 'gap-seven':
        return {...base,kind:'order',paragraphs:Object.fromEntries(question.options.map((option,i)=>['ABCDEFG'[i],option])),accepted:[question.answer]};
      case 'math-fill': case 'correction':
        return {...base,kind:'fill',accepted:question.accepted};
      case 'cn-subjective': case 'cn-modern': case 'cn-classical': case 'cn-poem': case 'cn-writing': case 'math-solution':
        return {...base,kind:'writing',reference:question.reference};
      case 'writing':
        return {...base,kind:'writing',reference:question.reference};
      case 'zh-en': case 'en-zh':
        return {...base,kind:'translation',text:item.text,reference:question.reference};
      case 'cn-multiple': case 'math-multiple': case 'cn-indefinite': case 'math-indefinite':
        return {...base,kind:item.section.endsWith('-multiple')?'multiple':'indefinite',options:question.options,answer:question.answer,optionsHtml:question.options.map(option=>Hub.e(option))};
      default:
        return {...base,kind:'mc',options:question.options,answer:question.answer,optionsHtml:question.options.map(option=>Hub.e(option))};
    }
  },

  oralPacket(items, minutes) {
    const school = Hub.schoolById(Hub.school);
    const grounded=items.some(x=>x.sourceJobId),label=grounded?'多语言资料研习':'日语';
    const list = items.slice(0, 20).map((item) => {
      const question = item.questions[0] || {};
      return {
        id: item.id,
        title: item.title,
        prompt: question.stem || item.title,
        guide: question.guide && question.guide.length ? question.guide : ['先给出判断，再举一个可核查的例子。'],
        followups: question.followups || [],
        reference: (question.reference || question.analysis || '')+(question.evidence?.length?"\n\n材料依据（生成时快照，待审核）：\n"+question.evidence.map(e=>e.title+" · "+e.version+" · 第"+e.paragraph+"段："+e.quote).join("\n"):""),
        text: item.text || '',
        level: item.difficulty,
        source: { label: item.sourceNote, kind: 'AI 生成' },
        language: '中文',
        prepSeconds: 45,
        answerSeconds: Math.max(60, Math.min(300, Math.floor((minutes * 60) / Math.max(1, items.length)))),
        terms: [],
        version: '2.0',
        countryLanguageId: grounded?null:'ja',
        schoolSpecific: false,
      };
    });
    const packet = {
      schema: 1,
      kind: 'oral',
      schoolId: Hub.school,
      languageId: grounded?'research':'ja',
      languageLabel: label,
      schoolName: (school?.name || '') + ' · '+label,
      items: list,
      count: list.length,
      createdAt: new Date().toISOString(),
      title: (school?.short || '训练') + ' · AI 文学口试 · ' + (document.getElementById('ai-topic')?.value || ''),
      note: '本卷为 AI 生成的文学口试练习，标注“待审核”，不代表官方真题；参考答案仅作思路提示。',
    };
    Hub.validatePacket(packet);
    return packet;
  },

  async approve(id, revision) {
    try {
      await this.request('/api/question-bank', { method: 'PUT', body: { id, expectedRevision: revision, reviewStatus: 'approved' }, timeout: 20000 });
      this.state.bankLoaded = false;
      await this.loadBank();
      toast('已标记为人工审核。');
    } catch (error) {
      this.showError(error.message);
    }
  },

  async remove(id, revision) {
    try {
      await this.request('/api/question-bank?id=' + encodeURIComponent(id) + '&revision=' + revision, { method: 'DELETE', timeout: 20000 });
      this.state.bankLoaded = false;
      await this.loadBank();
      toast('已从我的题库删除。');
    } catch (error) {
      this.showError(error.message);
    }
  },

  progressText(progress) {
    return progress && Number.isInteger(progress.recordedCalls) ? ' · 本次已登记 '+progress.recordedCalls+' 次模型调用（不等同实际计费）'+(progress.unconfirmedCalls?'，其中 '+progress.unconfirmedCalls+' 次结果待确认':'') : ' · 模型调用次数暂不可确认';
  },

  watchProgress(generation,delay=1000){
    this.stopProgress();
    const watch={};
    this.state.progressWatch=watch;
    const current=()=>this.state.progressWatch===watch&&this.isCurrentGeneration(generation);
    const poll=async()=>{
      if(!current())return;
      if(Date.now()>=generation.deadline){
        this.pauseGeneration(generation,'暂时无法确认原任务是否完成。');
        return;
      }
      try{
        const response=await this.readGeneration(generation.id,8000);
        if(!current())return;
        const progress=response.progress||{};
        this.state.progress=progress;
        if(progress.stage==='complete'&&this.acceptGeneration(generation,response,true))return;
        if(progress.stage==='failed'){
          this.failGeneration(generation,progress.error||'原任务失败。',progress);
          return;
        }
        if(progress.stage==='interrupted'&&!generation.postPending){
          this.pauseGeneration(generation,'原任务可能中断，尚未查到已保存题目。');
          return;
        }
        const labels={waiting:'正在核对服务器是否收到任务',generating:'第一阶段：正在出题',validating:'正在检查题目结构与质量',auditing:'第二阶段：正在独立审题',complete:'出题完成，正在取回结果',interrupted:'正在确认原任务是否中断'};
        this.state.notice=(labels[progress.stage]||'正在核对原任务')+this.progressText(progress);
        this.setStatus(this.state.notice);
      }catch(error){
        if(current()){
          if(error.status===401||error.status===403){
            this.pauseGeneration(generation,'当前登录状态无法读取原任务。');
            return;
          }
          this.state.notice='状态暂时无法读取，正在核对原任务…';
          this.setStatus(this.state.notice);
        }
      }finally{
        if(current())this.state.progressTimer=setTimeout(poll,Math.min(2000,Math.max(0,generation.deadline-Date.now())));
      }
    };
    this.state.progressTimer=setTimeout(poll,delay);
  },

  readGeneration(id,timeout){
    return this.request('/api/ai-questions?'+new URLSearchParams({requestId:id,result:'1'}),{timeout});
  },

  stopProgress(){
    clearTimeout(this.state.progressTimer);
    this.state.progressTimer=null;
    this.state.progressWatch=null;
  },

  renderPreview() {
    const box = document.getElementById('ai-preview');
    if (!box) return;
    if (!this.state.items.length) {
      box.replaceChildren();
      this.renderCount();
      return;
    }
    const total = this.state.items.reduce((n, item) => n + item.questions.length, 0);
    const audit=Array.isArray(this.state.meta?.qualityAudit)?this.state.meta.qualityAudit:[];
    const auditHtml=this.state.previewMode==='review'&&audit.length?'<details class="hub-panel ai-quality-audit" open><summary>独立审题记录 · '+audit.length+' 道均通过</summary><ol>'+audit.map(row=>'<li><strong>第 '+this.escape(row.n)+' 题</strong><p>'+this.escape(row.reason)+'</p></li>').join('')+'</ol><p class="hub-form-note">自动审题只提供第二道检查，不替代你对材料、答案与解析的最终核对。</p></details>':'';
    box.innerHTML = `<div class="section-top"><div><span class="hub-kicker">生成结果 · 请核对后再保存</span><h2>${total} 题 · ${this.escape(this.state.meta?.model || '')} · ${((this.state.meta?.elapsedMs || 0) / 1000).toFixed(1)} 秒</h2><p class="hub-form-note">生成内容标注为“AI 生成 · 待审核”。保存后可在“我的题库”查看，并被并入组卷库存。</p></div><span class="version-pill">待审核</span></div>
      <div class="studio-actions"><button class="btn ${this.state.previewMode==='practice'?'primary':'secondary'}" type="button" data-ai-action="practice-mode" aria-pressed="${this.state.previewMode==='practice'}">练习预览（隐藏答案）</button><button class="btn ${this.state.previewMode==='review'?'primary':'secondary'}" type="button" data-ai-action="review-mode" aria-pressed="${this.state.previewMode==='review'}">审核模式（显示解析）</button><button class="btn secondary" type="button" data-ai-action="compose-ai">开始选中题目练习</button></div>
      ${auditHtml}
      <div class="ai-preview-list">${this.state.items.map((item) => this.previewItem(item)).join('')}</div>
      <div class="studio-actions">
        <button class="btn primary" type="button" data-ai-action="save">保存选中到我的题库</button>
        <button class="btn secondary" type="button" data-ai-action="save-compose">保存并组卷</button>
        <button class="btn secondary" type="button" data-ai-action="select-all">全选</button>
        <button class="btn secondary" type="button" data-ai-action="select-none">取消全选</button>
        <span class="hub-form-note" id="ai-selected-count">${this.state.selected.size} / ${this.state.items.length} 组</span>
      </div>`;
    this.renderCount();
  },

  previewItem(item) {
    const checked = this.state.selected.has(item.id) ? 'checked' : '';
    const heading = (item.subject==='英语'?englishAITypes:newAITypes[item.subject])?.find(type=>type.id===item.section)?.label || item.subject;
    return `<article class="ai-preview-item">
      <header><label class="hub-check"><input type="checkbox" data-ai-select="${this.escape(item.id)}" ${checked}>选择</label>
        <span class="hub-record-kind">AI 生成 · 待审核</span><span class="version-pill">${this.escape(heading)} · ${this.escape(item.difficulty)}</span></header>
      <h3>${this.escape(item.title)}</h3>
      ${item.text ? `<details class="ai-passage" ${this.state.previewMode==='practice'?'open':''}><summary>阅读原文（${item.text.length} 字符）</summary><div>${item.paragraphs.length ? item.paragraphs.map((p) => `<p>${this.escape(p)}</p>`).join('') : `<p>${this.escape(item.text)}</p>`}</div></details>` : ''}
      ${item.questions.map((question, index) => `<div class="ai-question">
        <p class="ai-stem"><b>${index + 1}.</b> ${this.escape(question.stem)}</p>
        ${question.options.length ? `<ol class="ai-options">${question.options.map((option, i) => `<li><b>${'ABCDEFG'[i]}</b>${this.escape(option)}</li>`).join('')}</ol>` : ''}
        ${this.state.previewMode==='review'?`<p class="ai-answer">答案：${question.answer ? this.escape(question.answer) : question.accepted?.length ? this.escape(question.accepted.join(' / ')) : '参考回答见下'}</p>
        <p class="ai-analysis">解析：${this.escape(question.analysis)}</p>${question.evidence?.length?`<details><summary>材料依据（生成时快照）</summary>${question.evidence.map(e=>`<p>${this.escape(e.title)} · ${this.escape(e.version)} · 第${e.paragraph}段：${this.escape(e.quote)}</p>`).join('')}</details>`:''}
        ${item.subject==='日本国别' ? '<details><summary>核查依据</summary><p>核对概念定义、年份及选项的唯一性。统计题可查 <a href="https://www.e-stat.go.jp/" target="_blank" rel="noreferrer">日本政府统计</a>，政策题可查 <a href="https://www.mhlw.go.jp/" target="_blank" rel="noreferrer">厚生劳动省</a>。这些是核查入口。</p></details>' : ''}
        ${question.reference ? `<p class="ai-reference">参考回答：${this.escape(question.reference)}</p>` : ''}
        ${question.guide?.length ? `<p class="hub-form-note">思路：${question.guide.map((guide) => this.escape(guide)).join('；')}</p>` : ''}`:''}
      </div>`).join('')}
    </article>`;
  },

  renderBank() {
    const box = document.getElementById('ai-bank');
    if (!box) return;
    if (this.state.bankBusy && !this.state.bank.length) {
      box.innerHTML = '<p class="hub-form-note">正在读取我的题库…</p>';
      return;
    }
    if (this.state.bankError) {
      box.innerHTML = `<div class="notice">${this.escape(this.state.bankError)} <button class="text-link" type="button" data-ai-action="reload-bank">重试</button></div>`;
      return;
    }
    if (!this.state.bank.length) {
      box.innerHTML = '<div class="empty-state ai-empty"><h3>我的题库还是空的</h3><p>生成后勾选并“保存选中到我的题库”，题目就会出现在这里，可从个人题库组卷。</p></div>';
      return;
    }
    const counts = {};
    for (const record of this.state.bank) counts[record.item.subject] = (counts[record.item.subject] || 0) + 1;
    box.innerHTML = `<div class="ai-bank-head"><p class="hub-form-note">共 ${this.state.bank.length} 组（当前科目、档位去重后 ${this.uniqueItems(this.state.bank.filter(({item})=>item.subject===(document.getElementById("ai-subject")?.value||"英语")&&(!this.state.bankTier||item.difficulty===this.state.bankTier)).map(({item})=>item)).length} 组可组卷）：${Object.entries(counts).map(([subject, n]) => `${this.escape(subject)} ${n}`).join(' · ')}。按当前所选科目和难度从个人题库组卷。</p>
      <div class="studio-actions"><label>题库难度<select id="ai-bank-difficulty"><option value="">全部难度</option>${["基础","进阶","挑战"].map(value=>`<option ${this.state.bankTier===value?"selected":""}>${value}</option>`).join("")}</select></label><button class="btn primary" type="button" data-ai-action="compose-bank">用我的题库组卷</button><button class="btn secondary" type="button" data-ai-action="compose-mixed">我的题库 + 本次 AI 新题混合组卷</button><button class="btn secondary" type="button" data-ai-action="reload-bank">刷新</button></div></div>
      <div class="ai-bank-list">${this.state.bank.filter(record=>!this.state.bankTier||record.item.difficulty===this.state.bankTier).map(record=>this.bankRow(record)).join('')||'<p>当前档位暂无题目。</p>'}</div>`;
    const page=new URL(location.href),wanted=page.searchParams.get('bankItem');
    if(wanted){
      const row=Array.from(box.querySelectorAll('[data-bank-id]')).find(el=>el.dataset.bankId===wanted);
      page.searchParams.delete('bankItem');
      history.replaceState(null,'',page.pathname+page.search+page.hash);
      if(row)requestAnimationFrame(()=>{if(row.isConnected){row.focus({preventScroll:true});row.scrollIntoView({block:'center'});}});
      else box.prepend(Object.assign(document.createElement('p'),{textContent:'所选题目已移除或不在当前题库列表中。'}));
    }
  },

  bankRow(record) {
    const item = record.item;
    const status = record.reviewStatus === 'approved' ? '已人工审核' : 'AI 生成 · 待审核';
    return `<article class="ai-bank-row" data-bank-id="${this.escape(record.id)}" tabindex="-1">
      <div class="ai-bank-main"><span class="hub-record-kind">${this.escape(item.subject)} · ${this.escape(item.difficulty)}</span>
        <h3>${this.escape(item.title)}</h3>
        <p>${item.questions.length} 题 · ${item.sourceJobId?'资料驱动 · ':''}${this.escape(status)} · 保存于 ${Hub.dateText(record.updatedAt, true)}</p></div>
      <div class="ai-bank-actions">
        ${record.reviewStatus === 'approved' ? '' : `<button class="btn secondary" type="button" data-ai-action="approve" data-id="${this.escape(record.id)}" data-revision="${record.revision}">标记已审核</button>`}
        <button class="btn secondary" type="button" data-ai-action="remove" data-id="${this.escape(record.id)}" data-revision="${record.revision}">删除</button>
      </div>
    </article>`;
  },

  showError(message, retryGeneration = false) {
    const box = document.getElementById('ai-error');
    if (!box) return;
    box.hidden = !message;
    const retry = retryGeneration ? '<button class="text-link" type="button" data-ai-action="retry">按原配置重试</button>' : '';
    box.innerHTML = message ? `${this.escape(message)} ${retry} <button class="text-link" type="button" data-ai-action="dismiss">关闭</button>` : '';
  },

  setStatus(message) {
    const el = document.getElementById('ai-status');
    if (el) el.textContent = message || '';
  },

  renderCount() {
    const el = document.getElementById('ai-selected-count');
    if (el && this.state.items.length) el.textContent = `${this.state.selected.size} / ${this.state.items.length} 组`;
  },

  applyVisibility() {
    const panel = document.getElementById('ai-studio');
    const form = document.getElementById('tier-form');
    if (!panel || !form) return;
    panel.hidden = !this.state.active;
    form.hidden = this.state.active;
    const preview = document.getElementById('tier-preview');
    if (preview) preview.hidden = true;
    const tabs = [...document.querySelectorAll('.flow-tabs button')];
    tabs.forEach((tab, index) => {
      if (tab.dataset.aiAction === 'tab') tab.classList.toggle('active', this.state.active);
      else tab.classList.toggle('active', !this.state.active && index === 0);
    });
  },

  async request(url, { method = 'GET', body, timeout = 30000 } = {}) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);
    try {
      const response = await StudySession.request(url, {
        method,
        headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
        credentials: 'same-origin',
        signal: controller.signal,
      });
      if (!response.headers.get('content-type')?.includes('application/json')) {
        const error=Error(response.status>=500?'网关暂未返回有效结果。':'无法读取服务器响应，请检查连接和登录。');
        if(!response.ok)error.status=response.status;
        throw error;
      }
      const data = await response.json();
      if (!response.ok) {
        const error = Error(data.error || '操作未完成');
        error.status = response.status;
        error.data = data;
        throw error;
      }
      return data;
    } catch (error) {
      if (error.name === 'AbortError') throw Error('请求超时，服务器状态需要核对。');
      throw error;
    } finally {
      clearTimeout(timer);
    }
  },

  async click(event) {
    const tab = event.target.closest('[data-ai-action="tab"]');
    if (tab) {
      this.state.active = !this.state.active;
      this.applyVisibility();
      if (this.state.active) document.getElementById('ai-studio')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    const button = event.target.closest('[data-ai-action]');
    if (!button) return;
    const action = button.dataset.aiAction;
    if(action==='recover'&&typeof AIGenerationRecovery!=='undefined'){await AIGenerationRecovery.recover(this);return;}
    if(action==='forget-recovery'&&typeof AIGenerationRecovery!=='undefined'&&!this.state.busy){
      if(AIGenerationRecovery.read()?.pending!==false&&!confirm('原任务可能仍在处理。清除后，再生成可能产生新的模型用量。确定清除吗？'))return;
      AIGenerationRecovery.forget();AIGenerationRecovery.attach();
      Object.assign(this.state,{requestId:null,requestKey:null,notice:''});
      this.showError('');this.setStatus('');
      return;
    }
    if (action === 'back') {
      this.state.active = false;
      this.applyVisibility();
      return;
    }
    if (action === 'practice-mode'||action==='review-mode'){this.state.previewMode=action==='review-mode'?'review':'practice';this.renderPreview();return;}
    if(action==='compose-ai')await this.compose('ai');
    if (action === 'save') await this.saveSelected();
    if (action === 'save-compose') {
      const saved = await this.saveSelected();
      if (saved) await this.compose('ai');
    }
    if (action === 'compose-bank') await this.compose('bank');
    if (action === 'compose-mixed') await this.compose('mixed');
    if (action === 'select-all') {
      this.state.selected = new Set(this.state.items.map((item) => item.id));
      this.renderPreview();
    }
    if (action === 'select-none') {
      this.state.selected = new Set();
      this.renderPreview();
    }
    if (action === 'retry') {
      if(this.state.lastRequest){this.state.formDraft=this.state.lastRequest;this.restoreForm();}
      await this.generate();
    }
    if (action === 'dismiss') this.showError('');
    if (action === 'reload-bank') {
      this.state.bankLoaded = false;
      this.loadBank();
    }
    if (action === 'approve') await this.approve(button.dataset.id, Number(button.dataset.revision));
    if (action === 'remove') await this.remove(button.dataset.id, Number(button.dataset.revision));
  },

  escape(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
  },
};

(function install() {
  if (typeof TierStudio === 'undefined') return;
  const baseInit = TierStudio.init.bind(TierStudio);
  TierStudio.init = function (data) {
    baseInit(data);
    AIStudio.init(data);
  };
  const baseRender = TierStudio.render.bind(TierStudio);
  TierStudio.render = function () {
    baseRender();
    AIStudio.attach();
  };
  window.AIStudio = AIStudio;
})();
