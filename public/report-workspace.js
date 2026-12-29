'use strict'
const ReportWorkspace = (() => {
  function render(report) {
    const token = Hub.routeToken, owner = PublicApp.session.userId
    const live = () => token === Hub.routeToken && owner === PublicApp.session.userId && StudySession.current()
    const practice = topic => {
      if (live()) void ReportTraining.open(topic)
    }
    StudyHome.show($('#screen'), StudyProgress.ReportWorkspace, {
      key: token, report,
      date: (value, withTime = false) => value && Number.isFinite(Date.parse(value))
        ? Hub.dateText(value, withTime) : '日期未记录',
      onPlan: topic => {
        if (!live()) return
        ReportPractice.suggestion = { title: (topic.subject + ' · 复习 ' + topic.tag).slice(0, 200), minutes: 15 }
        navigate('today')
      },
      onPractice: practice,
    })
    const query = new URL(location.href).searchParams
    const tag = query.get('reviewTag'), subject = query.get('reviewSubject')
    if (tag || subject) {
      const target = report.tags.find(t => t.tag === tag && t.subject === subject)
      if (target) practice(target)
      else StudyHome.show($('#report-practice-panel'), StudyProgress.ProgressMessage, {
        text: '该知识点暂未列入本次报告，可从错题库继续查找。',
      })
    }
  }
  return Object.freeze({ render })
})()
