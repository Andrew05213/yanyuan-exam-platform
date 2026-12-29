'use strict'
const ExamImports = {
  root: null,
  controller: null,
  serial: 0,
  worker: null,
  busy: false,
  data: null,
  record: null,
  groups: [],
  index: 0,
  ocrLoader: null,
  pageStates: [],
  reviewPage: 1,
  previewFile: null,
  fields: new WeakMap(),
  e(v) {
    return escapeHTML(String(v ?? ''))
  },
  leave() {
    this.serial++
    this.controller?.abort()
    this.worker?.terminate().catch(() => {})
    this.worker = null
    this.root = null
    this.record = null
    this.busy = false
    this.groups = []
    this.pageStates = []
    this.previewFile = null
    this.reviewPage = 1
    this.fields = new WeakMap()
  },
  async request(q = {}, body, raw = false, headers = {}) {
    const r = await StudySession.request('/api/exam-imports?' + new URLSearchParams(q), {
      method: body ? 'POST' : 'GET',
      cache: 'no-store',
      signal: this.controller.signal,
      headers: { ...(body && !raw ? { 'Content-Type': 'application/json' } : {}), ...headers },
      body: body ? (raw ? body : JSON.stringify(body)) : undefined,
    })
    if (!r.ok) {
      const d = await r.json().catch(() => ({}))
      throw Error(d.error || '操作未完成。')
    }
    return r.json()
  },
  render() {
    this.leave()
    if (!PublicApp.session.authenticated) {
      PublicApp.gate('登录后导入私人试卷')
      return
    }
    const s = document.querySelector('#screen')
    s.innerHTML =
      '<section class="page-heading"><h1>试卷导入</h1><p>上传原件，逐组校对，再加入自己的组卷题库</p></section><section class="ref-workspace ei-workspace"></section>'
    this.root = s.querySelector('.ei-workspace')
    this.controller = new AbortController()
    const url = new URL(location.href),
      id = url.searchParams.get('openImport')
    if (id) {
      url.searchParams.delete('openImport')
      history.replaceState(null, '', url.pathname + url.search + url.hash)
    }
    void this.load(id && /^[a-zA-Z0-9_-]{1,100}$/.test(id) ? id : '')
  },
  async load(id = '', notice = '') {
    const root = this.root,
      run = ++this.serial
    if (!root?.isConnected) return
    this.controller?.abort()
    this.controller = new AbortController()
    this.busy = false
    root.innerHTML = '<p role="status">读取试卷库…</p>'
    try {
      const list = await this.request(),
        detail = id ? await this.request({ id }) : null
      if (run !== this.serial || !root.isConnected) return
      this.data = list
      this.record = detail?.file || null
      this.groups = JSON.parse(JSON.stringify(this.record?.groups || []))
      this.index = 0
      this.reviewPage = 1
      this.previewFile = null
      this.fields = new WeakMap()
      this.draw()
      root.querySelector('[data-ei-msg]').textContent = notice
    } catch (e) {
      if (run === this.serial && root.isConnected) {
        root.innerHTML =
          '<p role="alert" class="ref-error">' +
          this.e(e.message) +
          '</p><button class="btn secondary">重新读取</button>'
        root.querySelector('button').onclick = () => this.load()
      }
    }
  },
  rights(current = 'private-use') {
    return Object.entries({
      'private-use': '合法取得，仅供本人学习',
      original: '本人原创',
      permission: '已获授权',
      'public-domain': '公版',
    })
      .map(
        ([k, v]) => '<option value="' + k + '" ' + (k === current ? 'selected' : '') + '>' + v + '</option>',
      )
      .join('')
  },
  draw() {
    const root = this.root,
      e = (v) => this.e(v),
      r = this.record
    root.innerHTML =
      '<section class="ref-panel"><p class="ref-muted">原件与题目仅本人可见。支持 TXT、结构化 JSON、DOCX 正文与 JPG/PNG 本机 OCR；PDF 自动逐页提取文字，扫描页在本机 OCR，自动保存私人待审核草稿。公式、表格、扫描误差需核对。每份8MB，最多30份/账户，100题/份；不得上传无权使用或含他人隐私的文件。</p><form data-ei-upload><label>原文件<input name="file" type="file" required multiple accept=".pdf,.docx,.txt,.json,.jpg,.jpeg,.png"></label><label>出处（必填：学校/机构、年份、试卷名称，未知明确写未知）<input name="source" maxlength="500" required></label><label>出处网址（如有，HTTPS）<input name="sourceUrl" maxlength="1000"></label><label>使用权限<select name="rights">' +
      this.rights() +
      '</select></label><label><input name="confirm" type="checkbox" required value="1">确认合法取得、仅本人学习，不自动发布</label><button class="btn primary">上传原件并识别</button><p class="ref-muted">选择多份时使用同一已确认出处，逐份保存原件，不自动覆盖或识别其他文件；保存后逐份打开识别。</p><div data-ei-queue role="status"></div></form></section><section class="ref-panel"><h2>我的原始试卷</h2><p>' +
      this.data.files.length +
      ' / 30</p><div class="ref-list">' +
      this.data.files
        .map(
          (f) =>
            '<article class="ref-item"><button class="kg-node" data-ei-file="' +
            e(f.id) +
            '">' +
            e(f.filename) +
            '</button><span>' +
            e(f.source) +
            ' · ' +
            (f.approved ? '已核对，可组卷' : '未审核，不参与组卷') +
            ' · ' +
            f.questionCount +
            '题</span></article>',
        )
        .join('') +
      '</div></section>' +
      (r ? '<section class="ref-panel" data-ei-edit></section>' : '') +
      '<p role="status" data-ei-msg></p><p><a href="#studio">返回组卷工作台</a></p>'
    root.querySelector('[data-ei-upload]').onsubmit = (ev) => {
      ev.preventDefault()
      const f = new FormData(ev.target)
      void this.upload(f)
    }
    root.querySelectorAll('[data-ei-file]').forEach((b) => (b.onclick = () => this.load(b.dataset.eiFile)))
    if (r) this.editor()
  },
  async upload(f) {
    const files = f.getAll('file')
    if (files.length > 1) {
      await this.uploadQueue(files, f)
      return
    }
    const file = files[0]
    if (!file || !file.size || file.size > 8 * 1024 * 1024) {
      this.msg('文件不能为空，每份最多 8 MB。')
      return
    }
    const run = this.serial
    await this.operation(async () => {
      const r = await this.request({ mode: 'upload' }, file, true, {
        'X-Exam-Metadata': encodeURIComponent(
          JSON.stringify({
            filename: file.name,
            source: f.get('source'),
            sourceUrl: f.get('sourceUrl'),
            rights: f.get('rights'),
            confirm: f.get('confirm') === '1',
          }),
        ),
      })
      if (run !== this.serial) return
      await this.load(r.id, '原件已保存，等待识别或校对。')
      if (this.record?.id === r.id) await this.operation(() => this.extract(file))
    })
  },
  async uploadQueue(files, f) {
    if (files.length > 10 || files.some((file) => !file.size || file.size > 8 * 1024 * 1024)) {
      this.msg('单次最多10份，每份非空且不超过8MB。')
      return
    }
    const run = this.serial,
      root = this.root,
      meta = {
        source: f.get('source'),
        sourceUrl: f.get('sourceUrl'),
        rights: f.get('rights'),
        confirm: f.get('confirm') === '1',
      }
    await this.operation(async () => {
      const box = root.querySelector('[data-ei-queue]'),
        list = document.createElement('ol')
      box.replaceChildren(list)
      const rows = files.map((file) => {
        const row = document.createElement('li')
        row.textContent = file.name + '：等待'
        list.append(row)
        return row
      })
      let saved = 0
      const notes = []
      for (const [i, file] of files.entries()) {
        if (run !== this.serial || this.controller.signal.aborted) return
        rows[i].textContent = file.name + '：上传中'
        try {
          await this.request({ mode: 'upload' }, file, true, {
            'X-Exam-Metadata': encodeURIComponent(JSON.stringify({ ...meta, filename: file.name })),
          })
          saved++
          rows[i].textContent = file.name + '：已保存原件'
          notes.push(file.name + '：已保存')
        } catch (e) {
          if (run !== this.serial) return
          rows[i].textContent = file.name + '：' + e.message
          notes.push(file.name + '：' + e.message)
        }
      }
      if (run === this.serial)
        await this.load(
          '',
          '批量上传：' +
            saved +
            '/' +
            files.length +
            ' 已保存原件。' +
            notes.join('；') +
            '。请逐份打开识别。',
        )
    })
  },
  msg(t) {
    const x = this.root?.querySelector('[data-ei-msg]')
    if (x) x.textContent = t
  },
  async operation(fn) {
    if (this.busy || !this.root) return
    this.busy = true
    const run = this.serial,
      root = this.root,
      controls = [...root.querySelectorAll('button,input,select,textarea')],
      old = controls.map((c) => c.disabled)
    controls.forEach((c) => (c.disabled = true))
    try {
      await fn()
    } catch (e) {
      if (root === this.root && run === this.serial) this.msg(e.message)
    } finally {
      if (run === this.serial) {
        this.busy = false
        controls.forEach((c, i) => (c.disabled = old[i]))
      }
    }
  },
  async docxText(file) {
    const b = new Uint8Array(await file.arrayBuffer()),
      v = new DataView(b.buffer)
    let end = -1
    for (let i = b.length - 22; i >= Math.max(0, b.length - 65557); i--) {
      if (v.getUint32(i, true) === 0x06054b50) {
        end = i
        break
      }
    }
    if (end < 0) throw Error('DOCX 目录无效。')
    const count = v.getUint16(end + 10, true)
    let off = v.getUint32(end + 16, true)
    if (count > 2000) throw Error('DOCX 部件过多。')
    for (let i = 0; i < count; i++) {
      if (off + 46 > b.length || v.getUint32(off, true) !== 0x02014b50) throw Error('DOCX 目录无效。')
      const flags = v.getUint16(off + 8, true),
        method = v.getUint16(off + 10, true),
        compressed = v.getUint32(off + 20, true),
        size = v.getUint32(off + 24, true),
        nl = v.getUint16(off + 28, true),
        el = v.getUint16(off + 30, true),
        cl = v.getUint16(off + 32, true),
        local = v.getUint32(off + 42, true),
        name = new TextDecoder().decode(b.slice(off + 46, off + 46 + nl))
      off += 46 + nl + el + cl
      if (name !== 'word/document.xml') continue
      if (flags & 1 || size > 2_000_000 || local + 30 > b.length || v.getUint32(local, true) !== 0x04034b50)
        throw Error('DOCX 正文超限或加密。')
      const start = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true)
      if (start + compressed > b.length) throw Error('DOCX 正文损坏。')
      let xml
      if (method === 0)
        xml = new TextDecoder('utf-8', { fatal: true }).decode(b.slice(start, start + compressed))
      else if (method === 8) {
        const reader = new Blob([b.slice(start, start + compressed)])
            .stream()
            .pipeThrough(new DecompressionStream('deflate-raw'))
            .getReader(),
          chunks = []
        let n = 0
        try {
          while (true) {
            const { done, value } = await reader.read()
            if (done) break
            n += value.length
            if (n > 2_000_000) {
              await reader.cancel()
              throw Error('DOCX 解压正文超限。')
            }
            chunks.push(value)
          }
        } finally {
          reader.releaseLock()
        }
        xml = await new Blob(chunks).text()
      } else throw Error('DOCX 压缩格式不支持。')
      if (/<!DOCTYPE|<!ENTITY/i.test(xml)) throw Error('DOCX XML 不安全。')
      const doc = new DOMParser().parseFromString(xml, 'application/xml')
      if (doc.querySelector('parsererror')) throw Error('DOCX XML 格式无效。')
      const ns = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main'
      return [...doc.getElementsByTagNameNS(ns, 'p')]
        .map((p) => [...p.getElementsByTagNameNS(ns, 't')].map((t) => t.textContent).join(''))
        .join('\n')
    }
    throw Error('DOCX 缺少正文。')
  },
  async imageText(file) {
    const run = this.serial
    if (!window.Tesseract) {
      if (!this.ocrLoader)
        this.ocrLoader = new Promise((resolve, reject) => {
          const s = document.createElement('script')
          s.src = '/ocr/tesseract.min.js'
          s.onload = resolve
          s.onerror = () => {
            this.ocrLoader = null
            s.remove()
            reject(Error('本机OCR组件不可用。'))
          }
          document.head.append(s)
        })
      await this.ocrLoader
    }
    if (run !== this.serial) throw Error('识别已取消。')
    let rejectError
    const error = new Promise((_, reject) => {
        rejectError = reject
      }),
      pending = Tesseract.createWorker('chi_sim+eng', 1, {
        workerPath: new URL('/ocr/worker.min.js', location.href).href,
        corePath: new URL('/ocr/core/', location.href).href,
        langPath: new URL('/ocr/data', location.href).href,
        gzip: false,
        workerBlobURL: false,
        cacheMethod: 'none',
        errorHandler: (e) => rejectError(Error(String(e).slice(0, 200))),
        logger: (m) => {
          if (run === this.serial && m.status === 'recognizing text')
            this.msg('本机OCR：' + Math.round((m.progress || 0) * 100) + '%')
        },
      })
    let expired = false,
      timer
    const timeout = new Promise((_, reject) => {
      timer = setTimeout(() => {
        expired = true
        reject(Error('识别超时，请改用文字或较清晰截图。'))
      }, 90000)
    })
    pending.then(
      (w) => {
        if (expired || run !== this.serial) w.terminate().catch(() => {})
      },
      () => {},
    )
    let worker
    try {
      worker = await Promise.race([pending, error, timeout])
      if (run !== this.serial) throw Error('识别已取消。')
      this.worker = worker
      const { data } = await Promise.race([worker.recognize(file), error, timeout])
      return data.text
    } finally {
      clearTimeout(timer)
      expired = true
      if (worker) await worker.terminate().catch(() => {})
      if (this.worker === worker) this.worker = null
    }
  },
  async extractPdf(file) {
    const record = this.record,
      signal = this.controller.signal
    if (record.confirmed === false) throw Error('请确认私人学习使用权限后再识别。')
    if (
      (record.approved || record.groups?.length || this.groups.some((g) => g.questions?.length)) &&
      !confirm('重新识别会替换现有题组并转为待审核，继续吗？')
    )
      return
    this.pageStates = []
    this.drawPageStates()
    const pages = await readExamPdf(file, {
      signal,
      recognize: (canvas) => this.imageText(canvas),
      progress: (t) => this.msg(t),
      onPage: (p) => {
        if (!signal.aborted) {
          this.pageStates[p.page - 1] = p
          this.drawPageStates()
        }
      },
    })
    signal.throwIfAborted()
    const { questions, warnings } = ExamImportParser.parsePages(pages)
    const batches = [[]]
    for (const question of questions) {
      const batch = batches.at(-1)
      if (batch.length === 50 || batch.some((item) => item.sourceNumber === question.sourceNumber))
        batches.push([])
      batches.at(-1).push(question)
    }
    if (batches.length > 10) throw Error('识别得到超过10个题组，请按原卷分节拆分后导入。')
    const groups = batches.map((batch, index) => {
      const first = batch[0]?.sourcePage,
        last = batch.at(-1)?.sourcePage
      const locator =
        first === last ? (first ? '第' + first + '页' : '全卷（待定位）') : '第' + first + '–' + last + '页'
      return {
        title: record.filename.slice(0, 135) + ' · ' + (index + 1),
        subject: '英语',
        section: 'mc',
        tier: 'tem4',
        locator,
        reason: '自动导入，科目、题型与难度待核对',
        text: '',
        questions: batch,
      }
    })
    groups[0].pdfPages = pages
    groups[0].pdfWarnings = warnings
    groups[0].pdfRevised = {}
    const message =
      '已自动保存待审核：' +
      pages.length +
      '页，识别出' +
      questions.length +
      '道四选一。请核对科目、难度和答案；其余内容见逐页原文。'
    await this.request(
      {},
      {
        action: 'save',
        id: record.id,
        revision: record.revision,
        source: record.source,
        sourceUrl: record.sourceUrl,
        rights: record.rights,
        confirm: record.confirmed !== false,
        approved: false,
        reviewConfirmed: false,
        reextract: true,
        groups,
      },
    )
    let warning = ''
    if (record.approved) {
      try {
        await PublicApp.refreshPrivateImports()
      } catch {
        warning = ' 库存刷新失败，组卷时将重新读取。'
      }
    }
    if (!signal.aborted) await this.load(record.id, message + warning)
  },
  validateQuestions(questions) {
    if (
      !Array.isArray(questions) ||
      questions.length > 50 ||
      questions.some(
        (q) =>
          !q ||
          typeof q !== 'object' ||
          Array.isArray(q) ||
          (q.kind === 'mc' && q.options != null && !Array.isArray(q.options)),
      )
    )
      throw Error('每组最多50题，请核对题目格式和选择题选项数组。')
  },
  async extract(file) {
    const root = this.root,
      run = this.serial,
      ext = file.name.split('.').pop().toLowerCase()
    try {
      let t = ''
      if (ext === 'pdf') {
        await this.extractPdf(file)
        return
      }
      if (ext === 'json') {
        const j = JSON.parse(await file.text())
        if (!Array.isArray(j.groups) || !j.groups.length)
          throw Error('JSON 须包含 groups 数组，请使用导入题组格式。')
        if (run !== this.serial) return
        if (j.groups.length > 10) throw Error('每份最多10组，请拆分文件后导入。')
        let total = 0
        for (const group of j.groups) {
          if (!group || typeof group !== 'object' || Array.isArray(group)) throw Error('题组格式无效。')
          if (
            group.subject != null &&
            (typeof group.subject !== 'string' || !['语文', '数学', '英语'].includes(group.subject))
          )
            throw Error('请核对题组科目。')
          if (['pdfPages', 'pdfRevised', 'pdfWarnings'].some((k) => k in group))
            throw Error('本次仅导入题组。PDF 识别记录请通过原件生成。')
          this.validateQuestions(group?.questions)
          total += group.questions.length
        }
        if (total > 100) throw Error('每份最多100题，请拆分文件后导入。')
        this.groups = j.groups
        this.index = 0
        this.editor()
        this.msg('JSON 已读取，核对全部题组后保存。')
        return
      }
      if (ext === 'txt') t = await file.text()
      else if (ext === 'docx') t = await this.docxText(file)
      else t = await this.imageText(file)
      if (run !== this.serial || !root.isConnected) return
      const input = root.querySelector('[data-ei-text]')
      input.value = t.slice(0, 60000)
      delete input.dataset.sourcePage
      this.rememberText(root, this.groups[this.index])
      this.msg('识别文字已填入；核对后点击解析题目。' + (t.length > 60000 ? ' 原文过长，请分段。' : ''))
    } catch (e) {
      if (run === this.serial) this.msg('原件已保存；自动读取失败：' + e.message)
    }
  },
  drawPageStates() {
    const box = this.root?.querySelector('[data-ei-progress]')
    if (!box) return
    box.replaceChildren()
    for (const p of this.pageStates) {
      if (!p) continue
      const el = document.createElement('span')
      el.textContent =
        '第' +
        p.page +
        '/' +
        p.total +
        '页 · ' +
        ({
          reading: '读取中',
          ocr: 'OCR中',
          done: p.method === 'ocr' ? 'OCR完成' : '文字提取完成',
          empty: '空白待核对',
          failed: '失败待重试',
        }[p.state] || p.state)
      box.append(el)
    }
  },
  field(group) {
    if (!this.fields.has(group)) this.fields.set(group, {})
    return this.fields.get(group)
  },
  rememberText(root, group) {
    const node = root.querySelector('[data-ei-text]')
    Object.assign(this.field(group), { text: node.value, page: node.dataset.sourcePage })
    root.querySelector('[data-ei-confirm]').checked = false
  },
  setupReview(root, group) {
    const state = this.field(group)
    const input = root.querySelector('[data-ei-text]')
    input.value = state.text ?? ''
    if (state.page) input.dataset.sourcePage = state.page
    const summary = document.createElement('aside')
    summary.className = 'ei-review-summary'
    summary.setAttribute('aria-label', '本次核对')
    summary.innerHTML =
      '<strong data-ei-step></strong><div data-ei-summary></div><p>解析框仅供暂存。请先解析或应用修改，再保存题组。保存待审核不会发布题目。</p>'
    root.querySelector('[data-ei-meta]').before(summary)
    const raw = root.querySelector('[data-ei-json]')
    const undo = document.createElement('button')
    undo.type = 'button'
    undo.className = 'btn secondary'
    undo.dataset.eiUndo = ''
    undo.textContent = '撤销未应用的 JSON'
    raw.closest('details').append(undo)
    const change = () => {
      root.querySelector('[data-ei-confirm]').checked = false
      if (raw.value === JSON.stringify(group.questions, null, 2)) delete state.json
      else state.json = raw.value
      this.syncReview(root, group)
    }
    raw.oninput = change
    undo.onclick = () => {
      raw.value = JSON.stringify(group.questions, null, 2)
      change()
    }
    if (state.json !== undefined) raw.closest('details').open = true
  },
  syncReview(root, group) {
    const pending = this.field(group).json !== undefined
    root.querySelector('[data-ei-undo]').hidden = !pending
    // Prevent overwriting hand-edited JSON by mutating the same list via a card.
    for (const control of root.querySelectorAll(
      '[data-ei-questions] input,[data-ei-questions] select,[data-ei-questions] textarea,[data-ei-questions] button,[data-ei-parse],[data-ei-addq]',
    ))
      control.disabled = pending
    const all = this.groups.flatMap((g) => g.questions)
    const missing = all.filter((q) => q.kind === 'mc' && !/^[A-D]$/.test(q.answer || '')).length
    const count = all.length + ' 题 · ' + this.groups.length + ' 组'
    const progress = '第 ' + (this.index + 1) + ' 组 · ' + group.questions.length + ' 题'
    root.querySelector('[data-ei-step]').textContent = this.record.approved
      ? '已入库版本 · ' + count
      : '待核对 · ' + count
    root.querySelector('[data-ei-summary]').textContent = pending
      ? '高级编辑未应用。请先应用或撤销 JSON 修改。'
      : progress + (missing ? ' · 全卷有 ' + missing + ' 道选择题需核对答案' : ' · 保存前请逐题核对原件')
  },
  editor() {
    const root = this.root.querySelector('[data-ei-edit]'),
      r = this.record,
      e = (v) => this.e(v),
      catalog = TierStudio.data
    if (!this.groups.length)
      this.groups.push({
        title: r.filename,
        subject: '英语',
        section: 'mc',
        tier: 'tem4',
        locator: '',
        reason: '本人核对原卷，难度人工标注',
        text: '',
        questions: [],
      })
    this.index = Math.min(this.index, this.groups.length - 1)
    const g = this.groups[this.index],
      opts = (a, c) =>
        a
          .map(
            (x) =>
              '<option value="' +
              e(x.id) +
              '" ' +
              (x.id === c ? 'selected' : '') +
              '>' +
              e(x.label) +
              '</option>',
          )
          .join(''),
      subject = Object.hasOwn(catalog.sections, g.subject) ? g.subject : '英语'
    root.innerHTML =
      '<h2>核对与入库 · ' +
      e(r.filename) +
      '</h2><p class="ref-muted">SHA-256：' +
      e(r.sha256) +
      ' · ' +
      e(r.mime) +
      '</p><p><a href="/api/exam-imports?mode=download&amp;id=' +
      e(r.id) +
      '" download>下载原文件核对</a></p><form data-ei-meta><label>出处<input name="source" maxlength="500" required value="' +
      e(r.source) +
      '"></label><label>出处网址<input name="sourceUrl" value="' +
      e(r.sourceUrl) +
      '" maxlength="1000"></label><label>使用权限<select name="rights">' +
      this.rights(r.rights) +
      '</select></label><label><input name="confirm" type="checkbox" value="1" checked required>确认私人学习使用</label></form><label>识别文字（可分段粘贴 PDF 文字）<textarea data-ei-text rows="8" maxlength="60000"></textarea></label><label>扫描页截图 OCR<input data-ei-page type="file" accept="image/png,image/jpeg"></label><div class="ref-inline"><button class="btn secondary" data-ei-extract>重新读取原文件</button><button class="btn secondary" data-ei-parse>解析四选一题目</button></div><p class="ref-muted" data-ei-warnings></p><div data-ei-progress class="ei-progress" role="status"></div><div class="ref-inline"><label>题组<select data-ei-group>' +
      this.groups
        .map(
          (x, i) =>
            '<option value="' +
            i +
            '" ' +
            (i === this.index ? 'selected' : '') +
            '>' +
            e(i + 1 + ' · ' + x.title) +
            '</option>',
        )
        .join('') +
      '</select></label><button class="btn secondary" data-ei-add>添加题组</button><button class="btn secondary" data-ei-remove>删除当前题组</button></div><form data-ei-group-form><label>题组名称<input name="title" maxlength="150" value="' +
      e(g.title) +
      '"></label><label>科目<select name="subject">' +
      Object.keys(catalog.sections)
        .map((s) => '<option ' + (s === subject ? 'selected' : '') + '>' + e(s) + '</option>')
        .join('') +
      '</select></label><label>题型<select name="section">' +
      opts(catalog.sections[subject], g.section) +
      '</select></label><label>难度<select name="tier">' +
      opts(catalog.tiers[subject], g.tier) +
      '</select></label><label>原卷位置（必填，如第2页第6–10题）<input name="locator" maxlength="150" value="' +
      e(g.locator) +
      '"></label><label>难度依据<input name="reason" maxlength="1000" value="' +
      e(g.reason) +
      '"></label><label>完整配套阅读/完形材料（按题型需要）<textarea name="text" rows="5">' +
      e(g.text) +
      '</textarea></label><div data-ei-questions></div><button type="button" class="btn secondary" data-ei-addq>手工添加选择题</button><details><summary>高级编辑 / 其他题型 JSON</summary><p class="ref-muted">支持原系统 mc/fill/order/writing/translation 格式；填空 accepted 数组，排序 paragraphs 对象及 accepted，主观题 reference 可空。保留 sourceNumber。</p><textarea data-ei-json rows="8">' +
      e(JSON.stringify(g.questions, null, 2)) +
      '</textarea><button type="button" class="btn secondary" data-ei-apply>应用题目 JSON</button></details></form><label><input type="checkbox" data-ei-confirm>已逐题核对原件、出处、题号、题型、答案与分级</label><div class="ref-inline"><button class="btn secondary" data-ei-save>保存待审核</button><button class="btn primary" data-ei-approve>确认入私人题库</button><button class="btn secondary" data-ei-delete>删除导入及原件</button></div>'
    this.setupReview(root, g)
    const pdfGroup = this.groups.find((x) => Array.isArray(x.pdfPages))
    if (pdfGroup) this.reviewPanel(root, pdfGroup)
    this.drawPageStates()
    root.querySelector('[data-ei-text]').addEventListener('input', (ev) => {
      delete ev.target.dataset.sourcePage
      this.rememberText(root, g)
      root.querySelector('[data-ei-confirm]').checked = false
    })
    const meta = root.querySelector('[data-ei-meta]')
    const consent = meta.elements.namedItem('confirm')
    consent.checked = r.confirmed !== false
    meta.onsubmit = (event) => event.preventDefault()
    meta.oninput = () => {
      root.querySelector('[data-ei-confirm]').checked = false
      const f = new FormData(meta)
      r.source = f.get('source')
      r.sourceUrl = f.get('sourceUrl')
      r.rights = f.get('rights')
      r.confirmed = consent.checked
    }
    const form = root.querySelector('[data-ei-group-form]')
    const remember = () => {
      const f = new FormData(form)
      for (const k of ['title', 'subject', 'section', 'tier', 'locator', 'reason', 'text']) g[k] = f.get(k)
    }
    form.onsubmit = (event) => event.preventDefault()
    form.oninput = (ev) => {
      if (ev.target.name) {
        remember()
        root.querySelector('[data-ei-confirm]').checked = false
      }
    }
    form.querySelector('[name=subject]').onchange = () => {
      remember()
      g.section = catalog.sections[g.subject][0].id
      g.tier = catalog.tiers[g.subject][0].id
      this.editor()
    }
    root.querySelector('[data-ei-group]').onchange = (ev) => {
      remember()
      this.index = Number(ev.target.value)
      this.editor()
    }
    root.querySelector('[data-ei-add]').onclick = () => {
      remember()
      if (this.groups.length >= 10) {
        this.msg('最多10个题组。')
        return
      }
      this.groups.push({
        title: '新题组',
        subject: g.subject,
        section: g.section,
        tier: g.tier,
        locator: '',
        reason: '本人核对原卷，难度人工标注',
        text: '',
        questions: [],
      })
      this.index = this.groups.length - 1
      this.editor()
    }
    root.querySelector('[data-ei-remove]').onclick = () => {
      if (confirm('删除当前未保存题组？')) {
        const snapshot = this.groups.find((x) => Array.isArray(x.pdfPages))
        this.groups.splice(this.index, 1)
        if (snapshot && this.groups.length && !this.groups.some((x) => Array.isArray(x.pdfPages)))
          Object.assign(this.groups[0], {
            pdfPages: snapshot.pdfPages,
            pdfWarnings: snapshot.pdfWarnings,
            pdfRevised: snapshot.pdfRevised,
          })
        this.editor()
      }
    }
    root.querySelector('[data-ei-parse]').onclick = () => {
      try {
        if (g.questions.length && !confirm('以这段识别文字替换当前题组？')) return
        const input = root.querySelector('[data-ei-text]'),
          p = ExamImportParser.parse(input.value),
          page = Number(input.dataset.sourcePage)
        g.questions = p.questions.map((q) => ({
          ...q,
          ...(Number.isInteger(page) && page > 0 && page <= 120 ? { sourcePage: page } : {}),
        }))
        root.querySelector('[data-ei-confirm]').checked = false
        this.questions(root, g)
        root.querySelector('[data-ei-warnings]').textContent =
          p.warnings.join('；') || '已识别 ' + p.questions.length + ' 道四选一，请核对。'
      } catch (err) {
        this.msg(err.message)
      }
    }
    root.querySelector('[data-ei-addq]').onclick = () => {
      root.querySelector('[data-ei-confirm]').checked = false
      g.questions.push({
        sourceNumber: Math.max(0, ...g.questions.map((q) => Number(q.sourceNumber) || 0)) + 1,
        kind: 'mc',
        stem: '',
        options: ['', '', '', ''],
        answer: '',
        analysis: '',
        tag: '',
      })
      this.questions(root, g)
    }
    root.querySelector('[data-ei-apply]').onclick = () => {
      try {
        const a = JSON.parse(root.querySelector('[data-ei-json]').value)
        this.validateQuestions(a)
        delete this.field(g).json
        g.questions = a
        root.querySelector('[data-ei-confirm]').checked = false
        this.questions(root, g)
      } catch (err) {
        this.msg(err.message)
      }
    }
    root.querySelector('[data-ei-extract]').onclick = () =>
      void this.operation(async () => {
        const serial = this.serial
        if (r.confirmed === false) throw Error('请确认私人学习使用权限后再识别。')
        const response = await StudySession.request(
          '/api/exam-imports?mode=download&id=' + encodeURIComponent(r.id),
          { signal: this.controller.signal, cache: 'no-store' },
        )
        if (!response.ok) throw Error('原件不可用。')
        const bytes = await response.blob()
        if (serial === this.serial && this.record === r && root.isConnected)
          await this.extract(new File([bytes], r.filename, { type: r.mime }))
      })
    root.querySelector('[data-ei-page]').onchange = (ev) => {
      const file = ev.target.files[0]
      if (!file || file.size > 8 * 1024 * 1024) return
      void this.operation(async () => {
        const t = await this.imageText(file)
        if (this.root?.contains(root)) {
          const input = root.querySelector('[data-ei-text]')
          input.value = t.slice(0, 60000)
          delete input.dataset.sourcePage
          this.rememberText(root, g)
          this.msg('截图文字已识别。请填写对应原卷页码。')
        }
      })
    }
    root.querySelector('[data-ei-save]').onclick = () => {
      remember()
      void this.save(false)
    }
    root.querySelector('[data-ei-approve]').onclick = () => {
      remember()
      void this.save(true)
    }
    root.querySelector('[data-ei-delete]').onclick = () => {
      const run = this.serial
      if (confirm('删除该原件和私人题库中的对应题组？已保存的历史试卷不会撤回。'))
        void this.operation(async () => {
          await this.request({}, { action: 'delete', id: r.id, revision: r.revision })
          if (run !== this.serial) return
          await PublicApp.refreshPrivateImports().catch(() => {})
          if (run === this.serial) await this.load('', '已删除。')
        })
    }
    this.questions(root, g)
  },
  reviewPanel(root, g) {
    const e = (v) => this.e(v)
    const panel = document.createElement('section')
    panel.className = 'ei-review'
    const page = Math.min(Math.max(1, this.reviewPage), g.pdfPages.length)
    this.reviewPage = page
    g.pdfRevised ??= {}
    panel.innerHTML =
      '<h3>逐页核对工作台</h3><p class="ref-muted">原始识别为不可直接编辑的快照，并非原卷权威内容。修改修订栏不会自动改题干或答案。保存待审核或确认入库时保存两份文字。</p><div class="ref-inline"><label>原卷页码<select data-ei-review-page>' +
      g.pdfPages
        .map(
          (_, i) =>
            '<option value="' +
            (i + 1) +
            '" ' +
            (i + 1 === page ? 'selected' : '') +
            '>第 ' +
            (i + 1) +
            ' 页</option>',
        )
        .join('') +
      '</select></label><button type="button" class="btn secondary" data-ei-preview>显示原卷图像</button><button type="button" class="btn secondary" data-ei-rotate>旋转90°</button><button type="button" class="btn secondary" data-ei-use-page>将本页修订文字填入解析框</button></div><canvas data-ei-original-canvas hidden aria-label="原卷页面预览"></canvas><details><summary>局部裁剪 OCR</summary><p class="ref-muted">先显示原卷图像；以下百分比相对于当前旋转后的页面。裁剪只用于本机识别，不修改原文件。</p><div class="ref-inline" data-ei-crop><label>左缘 %<input type="number" data-crop="left" min="0" max="99" value="0"></label><label>上缘 %<input type="number" data-crop="top" min="0" max="99" value="0"></label><label>宽度 %<input type="number" data-crop="width" min="1" max="100" value="100"></label><label>高度 %<input type="number" data-crop="height" min="1" max="100" value="100"></label></div><button type="button" class="btn secondary" data-ei-crop-ocr>识别选区</button><label>局部识别结果（待核对）<textarea readonly data-ei-crop-result rows="4"></textarea></label><button type="button" class="btn secondary" data-ei-crop-use>追加到本页修订文字</button></details><div class="ei-review-columns"><label>原始识别（只读）<textarea data-ei-original-text readonly rows="10">' +
      e(g.pdfPages[page - 1]) +
      '</textarea></label><label>人工修订<textarea data-ei-revised-text rows="10" maxlength="60000">' +
      e(g.pdfRevised[page] ?? g.pdfPages[page - 1]) +
      '</textarea></label></div><p data-ei-review-status role="status"></p><details><summary>识别警告</summary><pre>' +
      e((g.pdfWarnings || []).join('\n') || '暂无自动警告，仍须人工核对。') +
      '</pre></details>'
    root.querySelector('[data-ei-progress]').after(panel)
    let rotation = 0
    const status = panel.querySelector('[data-ei-review-status]'),
      canvas = panel.querySelector('canvas')
    panel.querySelector('[data-ei-revised-text]').oninput = (ev) => {
      g.pdfRevised[page] = ev.target.value
      root.querySelector('[data-ei-confirm]').checked = false
    }
    panel.querySelector('[data-ei-review-page]').onchange = (ev) => {
      this.reviewPage = Number(ev.target.value)
      panel.remove()
      this.reviewPanel(root, g)
    }
    panel.querySelector('[data-ei-use-page]').onclick = () => {
      const input = root.querySelector('[data-ei-text]')
      input.value = g.pdfRevised[page] ?? g.pdfPages[page - 1]
      input.dataset.sourcePage = String(page)
      this.rememberText(root, this.groups[this.index])
      status.textContent = '已填入解析框。解析将替换当前题组，请核对跨页题及原页码。'
    }
    const render = async () => {
      const run = this.serial,
        id = this.record.id,
        signal = this.controller.signal
      await this.operation(async () => {
        try {
          if (!this.previewFile) {
            const r = await StudySession.request(
              '/api/exam-imports?mode=download&id=' + encodeURIComponent(id),
              { signal, cache: 'no-store' },
            )
            if (!r.ok) throw Error('原卷不可用。')
            const file = await r.blob()
            if (run !== this.serial || !panel.isConnected || signal.aborted) return
            this.previewFile = file
          }
          if (run !== this.serial || !panel.isConnected) return
          await renderExamPdfPage(this.previewFile, page, canvas, { signal, rotation })
          if (run === this.serial && panel.isConnected) {
            canvas.hidden = false
            status.textContent = '原卷第 ' + page + ' 页 · 本机预览，不调用 AI。'
          }
        } catch (e) {
          if (panel.isConnected) status.textContent = e.message
        }
      })
    }
    panel.querySelector('[data-ei-preview]').onclick = () => void render()
    panel.querySelector('[data-ei-rotate]').onclick = () => {
      rotation = (rotation + 90) % 360
      void render()
    }
    panel.querySelector('[data-ei-crop-ocr]').onclick = () => {
      if (canvas.hidden || !canvas.width || !canvas.height) {
        status.textContent = '请先显示原卷图像。'
        return
      }
      const v = Object.fromEntries(
        [...panel.querySelectorAll('[data-crop]')].map((el) => [
          el.dataset.crop,
          el.value.trim() === '' ? NaN : Number(el.value),
        ]),
      )
      if (
        Object.values(v).some((x) => !Number.isFinite(x)) ||
        v.left < 0 ||
        v.top < 0 ||
        v.width <= 0 ||
        v.height <= 0 ||
        v.left + v.width > 100 ||
        v.top + v.height > 100
      ) {
        status.textContent = '裁剪范围无效，须在页面内。'
        return
      }
      void this.operation(async () => {
        const c = document.createElement('canvas')
        const x = Math.floor((canvas.width * v.left) / 100),
          y = Math.floor((canvas.height * v.top) / 100),
          w = Math.min(canvas.width - x, Math.max(1, Math.round((canvas.width * v.width) / 100))),
          h = Math.min(canvas.height - y, Math.max(1, Math.round((canvas.height * v.height) / 100)))
        c.width = w
        c.height = h
        try {
          c.getContext('2d').drawImage(canvas, x, y, w, h, 0, 0, w, h)
          const text = await this.imageText(c)
          if (panel.isConnected) {
            panel.querySelector('[data-ei-crop-result]').value = text.slice(0, 60000)
            status.textContent = '局部识别完成；请先核对，结果未修改题库。'
          }
        } finally {
          c.width = c.height = 0
        }
      })
    }
    panel.querySelector('[data-ei-crop-use]').onclick = () => {
      const text = panel.querySelector('[data-ei-crop-result]').value
      if (!text.trim()) {
        status.textContent = '暂无局部识别结果。'
        return
      }
      const field = panel.querySelector('[data-ei-revised-text]'),
        next = field.value + '\n' + text
      if (next.length > 60000) {
        status.textContent = '修订文字超限，请手动整理。'
        return
      }
      field.value = next
      field.dispatchEvent(new Event('input', { bubbles: true }))
      status.textContent = '已追加至修订栏，尚未保存或入库。'
    }
  },
  questions(root, g) {
    const area = root.querySelector('[data-ei-questions]'),
      e = (v) => this.e(v)
    area.innerHTML = g.questions
      .map(
        (q, i) =>
          '<article class="ref-item" data-ei-q="' +
          i +
          '">' +
          (q.sourcePage ? '<p>PDF 第 ' + e(q.sourcePage) + ' 页</p>' : '') +
          '<label>原卷页码（未知留空）<input type="number" min="1" max="120" data-q="sourcePage" value="' +
          e(q.sourcePage || '') +
          '"></label><label>原题号<input type="number" min="1" max="10000" data-q="sourceNumber" value="' +
          e(q.sourceNumber) +
          '"></label><label>题干<textarea data-q="stem">' +
          e(q.stem) +
          '</textarea></label>' +
          (q.kind === 'mc'
            ? '<label>选项 A–D（每行一个）<textarea data-q="options" rows="4">' +
              e((q.options || []).join('\n')) +
              '</textarea></label><label>答案（未核对请留空）<select data-q="answer"><option value="">未知</option>' +
              ['A', 'B', 'C', 'D']
                .map((a) => '<option ' + (q.answer === a ? 'selected' : '') + '>' + a + '</option>')
                .join('') +
              '</select></label>'
            : '<p class="ref-muted">其他题型请在高级 JSON 中编辑答案。</p>') +
          '<label>原解析（没有则留空）<textarea data-q="analysis">' +
          e(q.analysis) +
          '</textarea></label><label>考点<input data-q="tag" value="' +
          e(q.tag) +
          '"></label><button type="button" class="btn secondary" data-ei-delq>移除题目</button></article>',
      )
      .join('')
    const json = root.querySelector('[data-ei-json]')
    json.value = this.field(g).json ?? JSON.stringify(g.questions, null, 2)
    this.syncReview(root, g)
    area.querySelectorAll('[data-ei-q]').forEach((card) => {
      const i = Number(card.dataset.eiQ),
        q = g.questions[i]
      card.oninput = (ev) => {
        const k = ev.target.dataset.q
        if (k) {
          root.querySelector('[data-ei-confirm]').checked = false
          q[k] =
            k === 'sourcePage'
              ? ev.target.value
                ? Number(ev.target.value)
                : null
              : k === 'sourceNumber'
                ? Number(ev.target.value)
                : k === 'options'
                  ? ev.target.value.split('\n')
                  : ev.target.value
          json.value = JSON.stringify(g.questions, null, 2)
          this.syncReview(root, g)
        }
      }
      card.querySelector('[data-ei-delq]').onclick = () => {
        g.questions.splice(i, 1)
        root.querySelector('[data-ei-confirm]').checked = false
        this.questions(root, g)
      }
    })
  },
  async save(approved) {
    const run = this.serial
    const unapplied = this.groups.findIndex((g) => this.fields.get(g)?.json !== undefined)
    if (unapplied >= 0) {
      this.msg('第 ' + (unapplied + 1) + ' 组有未应用的 JSON 修改。请先应用或撤销，再保存。')
      return
    }
    const r = this.record,
      root = this.root,
      meta = new FormData(root.querySelector('[data-ei-meta]'))
    if (meta.get('confirm') !== '1') {
      this.msg('请确认私人学习使用权限。')
      return
    }
    if (approved && !root.querySelector('[data-ei-confirm]').checked) {
      this.msg('请先核对全部题组并勾选确认。')
      return
    }
    await this.operation(async () => {
      await this.request(
        {},
        {
          action: 'save',
          id: r.id,
          revision: r.revision,
          source: meta.get('source'),
          sourceUrl: meta.get('sourceUrl'),
          rights: meta.get('rights'),
          confirm: meta.get('confirm') === '1',
          approved,
          reviewConfirmed: approved,
          groups: this.groups,
        },
      )
      if (run !== this.serial) return
      let warning = ''
      try {
        await PublicApp.refreshPrivateImports()
      } catch {
        warning = '；库存刷新失败，组卷时将重新读取。'
      }
      if (run === this.serial)
        await this.load(r.id, (approved ? '已确认入私人题库。' : '已保存待审核，暂不参与组卷。') + warning)
    })
  },
}
