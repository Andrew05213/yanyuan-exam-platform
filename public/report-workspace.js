'use strict'
const ReportWorkspace = (() => {
  const e = (v) => escapeHTML(String(v ?? ''))
  const date = (v) => (v && Number.isFinite(Date.parse(v)) ? Hub.dateText(v) : '日期未记录')
  function ratio(v) {
    return v?.answered ? v.correct + ' / ' + v.answered : '暂无作答'
  }
  function metric(title, bucket, hint) {
    const pct = bucket.answered ? Math.round((bucket.correct * 100) / bucket.answered) : null
    return `<section><h3>${e(title)}</h3><strong>${e(ratio(bucket))}</strong>${pct === null ? '' : `<meter min="0" max="100" value="${pct}" aria-label="${e(title)}正确率">${pct}%</meter>`}<small>${e(hint)}</small></section>`
  }
  function summary(r) {
    const o = r.objective,
      c = r.coverage
    return `<header class="page-heading"><h1>学习报告</h1><p>本人已保存的练习 · ${e(Hub.dateText(r.generatedAt, true))}</p></header>
    <nav class="report-tools" aria-label="报告操作"><a class="btn primary" href="#reviews">复习队列</a><a class="btn secondary" href="#mistakes">错题库</a><a class="text-link" href="#saved">学习档案</a>
    <button class="text-link" data-quality="report-export">导出分析数据</button></nav>
    <section class="report-totals"><h2>答对 / 已作答</h2><div class="report-metrics">
    ${metric('首次可见', o.first, '每道客观题只取首次可见的有效答题')}
    ${metric('同题后续', o.repeat, '在其他练习中再次回答的题次')}
    ${metric('错题复习', { answered: r.reviewAnswered, correct: r.reviewCorrect }, r.reviewedSets + ' 个错题组各取最新一轮')}</div>
    <p>笔试客观题合计 ${e(ratio(o))}。未答 ${o.unanswered} 题次，无法核分 ${r.unscorable} 题次，均不计入正确率。</p>
    <details class="report-coverage" ${r.truncated ? 'open' : ''}><summary>${r.truncated ? '报告仅覆盖部分档案 · ' : ''}统计范围与口径 · 纳入 ${r.recordsUsed}${c ? ' / ' + c.total : ''} 份</summary>
    ${c ? `<p>按最近更新顺序，最多取 ${e(c.recordLimit)} 份，合计 ${e(c.byteLimit / 1e6)} MB。范围外 ${e(c.outsideWindow)} 份，另有 ${e(c.skipped)} 份在读取时变化或格式异常。可从<a href="#saved">档案</a>核对原件。</p>` : ''}
    <p>${e(r.evidence)} 核分规则 v${e(r.scoringVersion)}。本机未归档的练习不在此列。</p></details></section>`
  }
  function sources(t) {
    return t.sources
      .map((s, i) => {
        const group = s.kind === 'error-set',
          q = s.qid ? '/q/' + s.qid : ''
        const title = group ? '错题组' : s.qid ? '第 ' + s.qid + ' 题' : '作答'
        return `<a class="text-link" href="#${group ? 'mistake/' : 'attempt/'}${encodeURIComponent(s.id)}${q}">${i + 1} · ${e(title)}${s.date ? ' · ' + e(date(s.date)) : ''}</a>${group ? `<a class="text-link" href="#mistake/${encodeURIComponent(s.id)}/redo">遮卷重练第 ${i + 1} 组</a>` : ''}`
      })
      .join('')
  }
  function tagList(r) {
    return `<section class="report-priorities"><h2>从错题开始</h2><p>${r.uniqueWrong} 道不同错题中，${r.repeatWrong} 道有多次记录。手动报错 ${r.manualErrorObservations} 条，另有 ${r.derivedOutsideWindow || 0} 条关联的原答卷不在本次范围内。</p>
    ${
      r.tags.length
        ? `<p>按不同错题数排序，展示 ${r.tags.length} / ${r.tagCount ?? r.tags.length} 个知识点。每项最多列出 5 份来源档案。</p>
    <ol class="report-topic-list">${r.tags
      .map(
        (t, i) => `<li>
      <div><h3><span>${e(t.subject)}</span> ${e(t.tag)}</h3><p>${t.uniqueWrong} 道不同错题 · ${t.observations} 次记录 · 最近 ${e(date(t.lastSeen))}</p>
      <p>首次 ${e(ratio(t.first))}　后续 ${e(ratio(t.repeat))}</p></div>
      <div class="report-topic-actions"><button class="btn secondary" data-report-action="practice" data-report-index="${i}">专项组卷</button><button class="btn secondary" data-report-action="plan" data-report-index="${i}">加入计划草稿</button></div>
      <details><summary>查看作答依据 · ${t.sources.length}</summary><div class="report-tools">${sources(t)}</div></details></li>`,
      )
      .join('')}</ol>`
        : '<p>目前还没有可核对的错题记录。先完成并保存一份练习，或在错题库手动报错。</p><a href="#studio" class="btn secondary">开始组卷</a>'
    }</section>`
  }
  function breakdown(r) {
    const s = r.subjective,
      a = r.reviewSummary,
      score = (v) =>
        v.count
          ? v.count + ' 题 · ' + Number(v.score.toFixed(2)) + ' / ' + Number(v.max.toFixed(2))
          : '无有效评分'
    const kinds = { mc: '单选', multiple: '多选', indefinite: '不定项', fill: '填空', order: '排序' }
    return `<section id="report-breakdown"><h2>按题型核对</h2><dl class="report-by-kind">${
      Object.entries(r.objective.byKind)
        .map(([k, v]) => `<div><dt>${e(kinds[k] || k)}</dt><dd>${e(ratio(v))}</dd></div>`)
        .join('') || '<div><dt>客观题</dt><dd>暂无作答</dd></div>'
    }</dl>
       <h3>笔试主观题得分</h3><p>人工 ${e(score(s.manual))}　AI ${e(score(s.ai))}　待批改 ${s.pending} 题次</p>
      ${
        a
          ? `<h3>最近一轮错题复习</h3>
      <p>共 ${a.total} 题次，答对 ${r.reviewCorrect}，答错 ${r.reviewAnswered - r.reviewCorrect}，未答 ${a.unanswered}，无法核对 ${a.unscorable}。另有 ${a.unmatched} 份复习未找到同范围的原组。</p>
      ${
        a.history.length
          ? `<details><summary>查看最近 ${a.history.length} 组记录</summary>
        ${a.history
          .map(
            (
              item,
            ) => `<div class="report-history-row"><strong>${e(date(item.date))}</strong><span>${e(ratio(item))} · 共 ${item.total} 题</span><div class="report-tools">
        <a href="#attempt/${encodeURIComponent(item.id)}">查看复习</a><a href="#mistake/${encodeURIComponent(item.parentId)}/redo">再练一轮</a></div></div>`,
          )
          .join('')}</details>`
          : ''
      }`
          : ''
      }</section>`
  }
  function performance(p) {
    if (!p) return ''
    const fmt = (v) => (v == null ? '未评分' : v + ' / 100')
    function history(rows, essay) {
      return rows.length
        ? `<details><summary>${essay ? '作文原稿与复评' : '口试与转写'} · 最近 ${rows.length} 份</summary>
     ${[...rows]
       .reverse()
       .map((item) => {
         const transcript = essay ? null : p.oralAI.find((x) => x.id === item.id)
         return `<div class="report-history-row"><div><strong>${e(date(item.date))}</strong><p>${e(item.type)} · ${e(item.language)}</p></div>
       <div><span>${essay ? '首次' : '口试'} ${e(fmt(item.score))} · ${e(item.reviewer)}</span><p>${essay ? '同稿最新 ' + e(fmt(item.latest)) : '文字 AI ' + e(fmt(transcript?.score))}</p></div>
       <a href="#${essay ? 'essay' : 'attempt'}/${encodeURIComponent(item.id)}">打开原档案</a></div>`
       })
       .join('')}</details>`
        : ''
    }
    return `<section id="report-performance"><h2>口试与作文评分历史</h2>
    <p>口试 ${p.oralRecords} 份，有效口头评分 ${p.oralRated} 份，文字 AI 评分 ${p.oralAIRated} 份。</p>
    ${history(p.oral, false)}<p>作文 ${p.essayRecords} 份，首次完整评分 ${p.essayRated} 份。</p>${history(p.essay, true)}
    <p>${e(p.note)}</p></section>`
  }
  function render(r) {
    const root = $('#screen')
    root.innerHTML = `<div class="report-workspace">${summary(r)}<div id="report-practice-panel"></div>
    ${tagList(r)}${breakdown(r)}${performance(r.performance)}${QualityUI.referenceSection(r.studyReferences)}</div>`
    root.querySelectorAll('[data-report-action]').forEach(
      (b) =>
        (b.onclick = () => {
          const t = r.tags[Number(b.dataset.reportIndex)]
          if (!t || !StudySession.current()) return
          if (b.dataset.reportAction === 'plan') {
            ReportPractice.suggestion = { title: (t.subject + ' · 复习 ' + t.tag).slice(0, 200), minutes: 15 }
            navigate('today')
          } else ReportTraining.open(t)
        }),
    )
    const query = new URL(location.href).searchParams,
      tag = query.get('reviewTag'),
      subject = query.get('reviewSubject')
    if (tag || subject) {
      const target = r.tags.find((t) => t.tag === tag && t.subject === subject)
      if (target) ReportTraining.open(target)
      else
        root.querySelector('#report-practice-panel').textContent =
          '该知识点暂未列入本次报告，可从错题库继续查找。'
    }
  }
  return { render }
})()
