'use strict'
const AIGrading = {
  enabled: false,
  info: '正在检查 AI 批改配置…',
  busy: false,
  requests: new Map(),
  listeners: new Set(),
  version: 0,
  configRequest: 0,
  failure: null,
  init() {
    window.addEventListener('focus', () => this.refresh())
    this.refresh()
  },
  async refresh() {
    const session = PublicApp.session
    if (!session.authenticated) return
    const owner = session.userId
    const request = ++this.configRequest
    const current = () => request === this.configRequest &&
      PublicApp.session.authenticated && PublicApp.session.userId === owner && StudySession.current()
    try {
      const response = await StudySession.request('/api/ai-grading', { cache: 'no-store' })
      const status = await response.json()
      if (!current()) return
      this.enabled = response.ok && !!status.enabled
      this.info = status.message || 'AI 批改暂时不可用。'
    } catch {
      if (!current()) return
      this.enabled = false
      this.info = 'AI 配置暂时无法读取，请刷新后重试。'
    }
    this.failure = null
    this.buttons()
  },
  buttons() {
    this.version++
    for (const update of this.listeners) update()
  },
  props(kind, { score = null, maxScore = 100, questionId = '', assessment = null, manuscript = null } = {}) {
    if (!['writing', 'translation', 'oral'].includes(kind)) kind = 'writing'
    const owner = PublicApp.session.userId
    const original = questionId ? Hub.answers?.[questionId] : null
    const flow = questionId && typeof StudyFlow !== 'undefined' ? StudyFlow : null
    const prior = flow?.aiGrades?.[questionId]
    const hasScore = flow?.manualScores && Object.hasOwn(flow.manualScores, questionId)
    const route = Hub.routeToken
    const draft = kind === 'oral' ? Hub.draft : null
    let version = -1
    let snapshot
    return {
      kind,
      maxScore,
      questionId,
      subscribe: (listener) => {
        this.listeners.add(listener)
        return () => this.listeners.delete(listener)
      },
      read: () => {
        if (version === this.version) return snapshot
        version = this.version
        const authenticated = PublicApp.session.authenticated && owner === PublicApp.session.userId && route === Hub.routeToken
        const blocked = !!draft && (Hub.draft !== draft || !!draft.answerNeedsReview)
        const unchanged = !questionId || (original === Hub.answers?.[questionId] && prior === flow?.aiGrades?.[questionId])
        // Once an answer is edited the old grade is invalid, even if the user types the same text again.
        const historical = hasScore ? flow.manualScores[questionId] : score
        const currentKind = manuscript ? (manuscript.kind === 'translation' ? 'translation' : 'writing') : kind
        const oralResult = !blocked && draft?.aiAssessment?.answer === draft?.answer ? draft?.aiAssessment : null
        const failure = this.failure
        const message = failure && failure.route === route && failure.kind === currentKind && failure.questionId === questionId
          ? failure.message : this.info
        snapshot = {
          kind: currentKind, authenticated, enabled: this.enabled, busy: this.busy, blocked, info: message,
          assessment: !authenticated || !unchanged ? null : draft ? oralResult : assessment,
          score: authenticated && unchanged ? historical : null,
        }
        return snapshot
      },
      onGrade: (button) => {
        if (!this.enabled || this.busy || !PublicApp.session.authenticated || route !== Hub.routeToken ||
          owner !== PublicApp.session.userId || !StudySession.current() || (draft && Hub.draft !== draft)) return
        return this.grade(button)
      },
    }
  },
 async context(button){
  if(!PublicApp.session.authenticated)throw Error('请先登录后批改。');if(Hub.busy)throw Error('请等待当前保存完成。');const qid=button.dataset.aiQuestion||'';
  if(qid){if(!Hub.writtenMeta||StudyFlow.writtenDirty)await StudyFlow.submitMixed();if(!Hub.writtenMeta||StudyFlow.writtenDirty)throw Error('请先核对答案并保存本次作答。');const record=Hub.writtenMeta;return {id:record.id,revision:record.revision,questionId:qid,signature:()=>JSON.stringify([Hub.writtenMeta?.id,Hub.packet,Hub.answers]),reload:()=>Hub.loadAttempt(record.id)};}
  if(button.dataset.aiGrade==='oral'){const d=Hub.draft;if(d?.answerNeedsReview)throw Error('请先核对录音并确认本次作答文字。');if(!d?.answer?.trim())throw Error('请填写作答文字，或分析录音后填入并核对转写。');if(!d.meta||d.dirty)await Hub.saveAttempt();if(Hub.draft!==d||d.answerNeedsReview)throw Error('作答已变更，请重新核对。');if(!d?.meta||d.dirty)throw Error('请先保存口试作答，并等待录音上传结束。');return {id:d.meta.id,revision:d.meta.revision,signature:()=>JSON.stringify([Hub.draft?.key,Hub.draft?.answer,Hub.draft?.audioId,Hub.draft?.answerNeedsReview]),reload:()=>Hub.loadAttempt(d.meta.id)};}
  const photosBusy=()=>WritingUI.uploading||WritingUI.ocrRunning||typeof EssayPhotos!=='undefined'&&EssayPhotos.blocked()
  if(photosBusy())throw Error('请先处理所选照片和识别结果。')
  WritingUI.readDraft()
  if(!WritingUI.draft.textConfirmed)throw Error('请先核对原稿并勾选确认。')
  const draftSignature=()=>{
    const d=WritingUI.draft
    return d&&JSON.stringify([d.kind,d.originalText,d.prompt,d.wordLimit,d.textConfirmed,d.images?.map(image=>image.id)])
  }
  const before=draftSignature(),route=Hub.routeToken,oldId=WritingUI.record?.id
  if(WritingUI.dirty||!WritingUI.record)await WritingUI.save()
  const r=WritingUI.record
  if(route!==Hub.routeToken||!StudySession.current()||!r||WritingUI.dirty||photosBusy()||
     oldId&&oldId!==r.id||before!==draftSignature())throw Error('当前原稿已变化，请重新核对后再批改。')
  // A late grade may not discard self-reflections, a photo upload, a
  // pending OCR preview or changes made in the import editor.
  const importBox=()=>document.querySelector('#essay-review-json')?.value||''
  const canReload=()=>!WritingUI.dirty&&!photosBusy()&&!importBox()&&StudySession.current()
  return {id:r.id,revision:r.revision,
    signature:()=>JSON.stringify([WritingUI.record?.id,WritingUI.record?.revision,draftSignature()]),
    canReload,reload:()=>WritingUI.load(r.id)}
 },
 async request(body){const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),110000);try{const r=await StudySession.request('/api/ai-grading',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:controller.signal});const data=await r.json();if(!r.ok)throw Error(data.error||'批改请求未完成。');return data;}finally{clearTimeout(timer);}},
  async grade(button) {
    if (this.busy) return
    const route = Hub.routeToken
    const owner = PublicApp.session.userId
    const kind = button.dataset.aiGrade
    const questionId = button.dataset.aiQuestion || ''
    const here = () => route === Hub.routeToken && owner === PublicApp.session.userId && StudySession.current()
    this.busy = true
    this.failure = null
    this.buttons()
    try {
      const context = await this.context(button)
      if (!here()) return
      const snapshot = context.signature()
      const key = JSON.stringify([owner, context.id, context.revision, context.questionId, snapshot])
      if (!this.requests.has(key)) this.requests.set(key, Hub.id('ai-request'))
      let result = await this.request({
        recordId: context.id,
        expectedRevision: context.revision,
        questionId: context.questionId,
        requestId: this.requests.get(key),
      })
      for (let i = 0; result.status === 'pending' && i < 55; i++) {
        await new Promise((resolve) => setTimeout(resolve, 2000))
        if (!here()) return
        const response = await StudySession.request('/api/ai-grading?jobId=' + encodeURIComponent(result.jobId), { cache: 'no-store' })
        if (!response.ok) throw Error('读取批改状态失败，请稍后再次点击查询。')
        result = await response.json()
      }
      if (result.status === 'pending') throw Error('批改仍在进行，再次点击可查询同一请求，不会重复调用模型。')
      this.requests.delete(key)
      if (!here()) return
      if (result.status !== 'succeeded') throw Error(result.error || '批改未完成，请核对用量记录后重试。')
      if (!result.result.applied)
        throw Error('批改已完成，但作答在处理中发生变化或保存冲突；结果保留在批改记录中，当前成绩未覆盖。')
      if (snapshot === context.signature() && (!context.canReload || context.canReload())) await context.reload()
      else toast('AI 批改已存入原作答档案；当前编辑内容保持不变。')
    } catch (e) {
      if (!here()) return
      const message = e.name === 'AbortError' ? '等待超时，再次点击可查询同一请求；请勿重复新建批改。' : e.message
      this.failure = { route, kind, questionId, message }
      toast(message)
    } finally {
      this.busy = false
      this.buttons()
    }
  },
}
