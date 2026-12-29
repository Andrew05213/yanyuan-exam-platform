import { validateMaterial } from './material-contracts'
import { isList, isRecord, isSafeInteger } from './study-contracts.ts'

export function field(v: unknown, max: number, required = true) {
  if (typeof v !== 'string' || v.length > max || (required && !v.trim()) || /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(v))
    throw Error('字段缺失或过长。')
  return v.trim()
}

export function origin(v: unknown) {
  if (!isRecord(v)) throw Error('字段缺失或过长。')
  const source = field(v.source, 500),
    sourceUrl = field(v.sourceUrl ?? '', 1000, false),
    rights = field(v.rights, 30)
  if (sourceUrl) {
    const u = new URL(sourceUrl)
    if (u.protocol !== 'https:' || u.username || u.password) throw Error('出处链接须为安全HTTPS地址。')
  }
  if (!['original', 'permission', 'public-domain', 'private-use'].includes(rights) || v.confirm !== true)
    throw Error('请确认合法来源及私人学习使用权限。')
  return { source, sourceUrl, rights }
}

export function fileType(name:string,b:Uint8Array){const e=name.split(".").pop()?.toLowerCase(),head=String.fromCharCode(...b.slice(0,5));if(!b.length)throw Error("文件为空。");if(e==="pdf"&&head==="%PDF-")return "application/pdf";if(e==="docx"&&b[0]===80&&b[1]===75&&b[2]===3&&b[3]===4)return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";if(e==="png"&&[137,80,78,71,13,10,26,10].every((v,i)=>b[i]===v))return "image/png";if(["jpg","jpeg"].includes(e||"")&&b[0]===255&&b[1]===216&&b[2]===255)return "image/jpeg";if(e==="txt"||e==="json"){const t=new TextDecoder("utf-8",{fatal:true}).decode(b);if(e==="json")JSON.parse(t);return e==="json"?"application/json":"text/plain;charset=utf-8";}throw Error("不支持的文件类型或文件头不匹配。");}

function position(question: Record<string, unknown>) {
  const { sourceNumber, sourcePage } = question
  if (!isSafeInteger(sourceNumber) || sourceNumber < 1 || sourceNumber > 10000)
    throw Error('原卷题号必须为不重复的正整数。')
  if (sourcePage != null && (!isSafeInteger(sourcePage) || sourcePage < 1 || sourcePage > 120))
    throw Error('PDF 页码无效。')
  return { sourceNumber, ...(sourcePage != null ? { sourcePage } : {}) }
}

export function groups(v: unknown, source: { source: string; sourceUrl: string }) {
  if (!isList(v) || v.length > 10) throw Error('每份文件最多10个题组。')
  let total = 0
  return v.map((g, i) => {
    if (!isRecord(g)) throw Error('题组格式无效。')
    const locator = field(g.locator, 150), questions = g.questions
    if (!isList(questions) || !questions.length || !questions.every(isRecord)) throw Error('题组必须含题目。')
    total += questions.length
    if (total > 100) throw Error('每份文件最多100题。')
    const positions = questions.map(position)
    if (new Set(positions.map((entry) => entry.sourceNumber)).size !== positions.length)
      throw Error('原卷题号必须为不重复的正整数。')
    const input = validateMaterial({
      ...g, source: source.source, sourceUrl: source.sourceUrl, rights: 'permission', shareConfirmed: true,
      fileIds: [], authorAlias: 'private',
      reason: field(g.reason ?? '上传者人工核对分级，非官方难度核验', 1000),
      questions: questions.map((q) => ({
        ...q, analysis: field(q.analysis ?? '', 12000, false) || '原卷未提供解析；未补造。',
      })),
    })
    if (input.payload.questions.some((q) => q.kind === 'mc' && new Set(q.options).size !== 4))
      throw Error('选项重复。')
    return {
      title: input.title, subject: input.subject, section: input.section, tier: input.tier, locator,
      reason: input.payload.reason, text: input.payload.text,
      questions: input.payload.questions.map((q, j) => ({ ...q, ...positions[j] })),
      groupIndex: i + 1,
    }
  })
}

type ExamRow = {
  id: string
  revision: number
  source: string
  filename: string
  source_url: string
  sha256: string
  payload: string
}

export function units(row: ExamRow) {
  const p: unknown = JSON.parse(row.payload)
  if (!isRecord(p) || p.approved !== true || !isList(p.groups)) return []
  return p.groups.flatMap((g) => {
    if (
      !isRecord(g) || !isSafeInteger(g.groupIndex) || typeof g.section !== 'string' ||
      typeof g.locator !== 'string' || typeof g.text !== 'string' || !isList(g.questions)
    ) throw Error('题组格式无效。')
    const id = 'private-import:' + row.id + ':g' + g.groupIndex + ':r' + row.revision,
      source = row.source + ' · 原文件：' + row.filename + ' · ' + g.locator
    const questions = g.questions.map((q) => {
      if (!isRecord(q) || !isSafeInteger(q.id)) throw Error('原始题号或参考答案需要核对。')
      const { sourceNumber, sourcePage } = position(q)
      return {
        ...q, id: q.id, sourceId: 'private-import:' + row.id + ':g' + g.groupIndex + ':q' + sourceNumber,
        originalNumber: sourceNumber, sourceNumber: g.section === 'cloze' ? q.id : sourceNumber,
        source: source + (sourcePage ? ' · PDF第' + sourcePage + '页' : '') + ' · 原题' + sourceNumber,
      }
    })
    // Keep OCR and correction snapshots private to the file detail view.
    const base = {
      id, subject: g.subject, section: g.section, tier: g.tier, title: g.title,
      classificationStatus: '本人核对，难度为人工标注', reason: g.reason, text: g.text,
      paragraphs: g.text ? g.text.split(/\n\s*\n/) : [],
      source, sourceUrl: row.source_url, materialId: id, importId: row.id, sourceFile: row.filename,
      sourceHash: row.sha256, sourceLocator: g.locator, questions,
    }
    if (['reading', 'cloze', 'ordering', 'gap-seven', 'modern', 'classical', 'poem'].includes(g.section))
      return [base]
    return questions.map((q) => ({ ...base, id: id + ':q' + q.id, materialId: id + ':q' + q.id, questions: [q] }))
  })
}
