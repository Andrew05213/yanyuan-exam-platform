'use strict'

// Raw bytes are kept intact until the whole legacy payload can be represented.
// The caller owns the paper-specific normalization and score computation.
const PracticeStorage = (() => {
  const record = value => value !== null && typeof value === 'object' && !Array.isArray(value)
  function decode(bytes, normalize) {
    const raw = JSON.parse(bytes)
    if (!record(raw) || !record(raw.papers) || !Array.isArray(raw.attempts)) {
      throw Error('无法识别练习备份格式。')
    }
    const clean = normalize(raw)
    const matched = (source, item) =>
      record(source) && record(item) && record(source.answers) &&
      Object.keys(source.answers).length === Object.keys(item.answers).length &&
      Object.entries(source.answers).every(([id, answer]) => item.answers[id] === answer) &&
      (source.elapsed == null || source.elapsed === item.elapsed)
    if (Object.keys(raw.papers).some(id => !Object.hasOwn(clean.papers, id) || !matched(raw.papers[id], clean.papers[id])) ||
        raw.attempts.length !== clean.attempts.length ||
        raw.attempts.some((item, i) => !matched(item, clean.attempts[i]))) {
      throw Error('备份包含缺失的试卷版本或无效作答。已保留原始数据。')
    }
    return clean
  }

  function open(storage, key, normalize) {
    let observed = null
    let problem = ''
    let value = null
    try {
      observed = storage.getItem(key)
      if (observed !== null) value = decode(observed, normalize)
    } catch (error) {
      problem = '此设备的旧记录无法完整读取，已停止覆盖。可在旧版练习中导出原件。'
    }

    function save(next) {
      if (problem) throw Error(problem)
      if (storage.getItem(key) !== observed) {
        problem = '另一个标签页已修改练习记录。请导出本页记录，刷新后再合并备份。'
        throw Error(problem)
      }
      const bytes = JSON.stringify(next)
      if (bytes === observed) return
      storage.setItem(key, bytes)
      if (storage.getItem(key) !== bytes) throw Error('本机保存未确认，请先导出备份。')
      observed = bytes
    }
    return {
      value, save,
      get warning() { return problem },
      get raw() { return observed },
    }
  }

  return Object.freeze({decode, open})
})()
