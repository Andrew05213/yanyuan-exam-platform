import { useRef, useState } from 'react'

type Option = { id: string; label: string }
type School = Option & { sections: Option[] }
type Config = {
  schema: 'tiers-v1'
  schoolId: string
  subject: string
  name: string
  minutes: number
  topics: string[]
  fullReadingSets: false
  excludeAttempted: boolean
  excludeGenerated: boolean
  excludeMaterials: boolean
  rows: [{ section: string; tier: string; count: number }]
}
type Proposal = {
  stock: number
  count: number
  skipped: number
  confirm: () => Promise<void>
}
type Training = {
  subject: string
  tag: string
  schools: School[]
  initialSchool: string
  tiers: Option[]
  preview: (config: Config, current: () => boolean) => Promise<Proposal | undefined>
}

function configuration(form: HTMLFormElement, subject: string, tag: string): Config {
  const fields = new FormData(form)
  const exclude = !fields.has('repeat')
  return {
    schema: 'tiers-v1',
    schoolId: String(fields.get('school') ?? ''),
    subject,
    name: ('知识点专项 · ' + tag).slice(0, 120),
    minutes: Number(fields.get('minutes')),
    topics: [],
    fullReadingSets: false,
    excludeAttempted: exclude,
    excludeGenerated: exclude,
    excludeMaterials: exclude,
    rows: [{
      section: String(fields.get('section') ?? ''),
      tier: String(fields.get('tier') ?? ''),
      count: Number(fields.get('count')),
    }],
  }
}

type Preview = Proposal & { config: Config; current: () => boolean }

export function ReportTraining({ subject, tag, schools, initialSchool, tiers, preview }: Training) {
  const [school, setSchool] = useState(initialSchool)
  const [result, setResult] = useState<Preview | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const serial = useRef(0)
  const sections = schools.find(s => s.id === school)?.sections ?? []

  function invalidate() {
    serial.current++
    setResult(null)
    setMessage('')
    setBusy(false)
  }
  async function prepare(form: HTMLFormElement) {
    if (busy) return
    const config = configuration(form, subject, tag)
    const generation = ++serial.current
    const current = () => form.isConnected && serial.current === generation &&
      JSON.stringify(config) === JSON.stringify(configuration(form, subject, tag))
    setResult(null)
    if (!config.rows[0].section) {
      setMessage('没有匹配题型。')
      return
    }
    setBusy(true)
    setMessage('正在核对库存…')
    try {
      const proposal = await preview(config, current)
      if (!current() || !proposal) return
      setMessage('')
      setResult({ ...proposal, config, current })
    } catch (error) {
      if (current()) setMessage(error instanceof Error ? error.message : '库存暂时无法读取。')
    } finally {
      if (generation === serial.current) setBusy(false)
    }
  }
  async function confirm() {
    if (busy || !result) return
    if (!result.current()) {
      setResult(null)
      setMessage('配置已变化，请重新核对。')
      return
    }
    setBusy(true)
    try {
      await result.confirm()
    } catch (error) {
      if (result.current()) {
        setResult(null)
        setMessage(error instanceof Error ? error.message : '专项组卷未完成。')
      }
    } finally {
      if (result.current()) setBusy(false)
    }
  }
  return (
    <form className="hub-panel hub-form flow-space" onChange={invalidate}
      onSubmit={e => { e.preventDefault(); void prepare(e.currentTarget) }}>
      <h2>专项训练 · {subject} / {tag}</h2>
      <p>只选包含该知识点的完整题组，其他知识点可能同时出现。默认排除已练和已生成题，不降档、不自动生成；可修改后重新预览。</p>
      <label>学校<select name="school" data-rp-school="" defaultValue={school} onChange={e => setSchool(e.currentTarget.value)}>
        {schools.map(s => <option value={s.id} key={s.id}>{s.label}</option>)}
      </select></label>
      <label>题型<select name="section" key={school} data-rp-section="">
        {sections.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
      </select></label>
      <label>难度<select name="tier" data-rp-tier="">
        <option value="any">混合已标级</option>
        {tiers.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}
      </select></label>
      <label>完整题组数量<select name="count" data-rp-count=""><option>1</option><option>2</option><option>3</option></select></label>
      <label>预计时长<select name="minutes" data-rp-minutes="" defaultValue="15">
        <option>10</option><option>15</option><option>20</option><option>25</option>
      </select> 分钟</label>
      <label><input type="checkbox" name="repeat" data-rp-repeat="" /> 明确允许已练 / 已生成题重复</label>
      <button className="btn secondary" type="submit" data-rp-preview="" disabled={busy}>核对真实库存与配置</button>
      <div data-rp-result="" role="status">
        {message || (!sections.length && '该学校题库没有精确匹配的知识点。请从原错题记录复习，或明确选择其他学校。')}
        {result && <>
          <p>精确匹配 {result.stock} 组，拟生成 {result.count} 小题 / {result.config.minutes} 分钟。
            {result.config.excludeAttempted ? '已启用去重。' : '已允许重复。'}
            {result.skipped > 0 && <>有 {result.skipped} 份格式异常档案未参与去重。</>}</p>
          <button type="button" className="btn primary" disabled={busy} onClick={confirm}>确认生成专项训练卷</button>
        </>}
      </div>
    </form>
  )
}
