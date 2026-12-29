import { useSyncExternalStore } from 'react'
import { Paragraphs, Points } from './shared'

type Evidence = {
  words: string
  observation: string
  advice: string
  startSeconds?: number | null
  endSeconds?: number | null
}
type Dimension = { name: string; score: number | null; reason: string; evidence: Evidence[] }
type Issue = { startSeconds: number; endSeconds: number; heard: string; advice: string }
type Feedback = {
  confidence: string
  summary: string
  score?: number | null
  dimensions?: Dimension[]
  pronunciation?: string
  fluency?: string
  issues?: Issue[]
  transcript?: string
  practice?: string[]
}
type SoundResultProps = {
  feedback: Feedback
  metrics: { durationSeconds: number; wordsPerMinute?: number | null }
  scope: string
  message: string
  onSeek: (seconds: number) => void
  onTranscript: () => void
}

function Dimensions({ feedback, onSeek }: Pick<SoundResultProps, 'feedback' | 'onSeek'>) {
  if (!Array.isArray(feedback.dimensions)) return <>
    <h4>历史声音反馈</h4>
    <Paragraphs text={feedback.pronunciation} />
    <Paragraphs text={feedback.fluency} />
    {feedback.issues?.map((issue, i) => (
      <p key={i}>{issue.startSeconds}—{issue.endSeconds}秒（近似）：{issue.heard} · {issue.advice}</p>
    ))}
  </>
  return <>
    <p><strong>{feedback.score == null ? '有项目无法判断，暂不计算总分。' : '语音参考总分 ' + feedback.score + ' / 100'}</strong></p>
    {feedback.dimensions.map((d, i) => <div key={i}>
      <h4>{d.name} · {d.score == null ? '无法判断' : d.score + ' / 20'}</h4>
      <Paragraphs text={d.reason} />
      <ul>{d.evidence.map((e, j) => {
        const start = e.startSeconds
        return <li key={j}>
          <strong>{e.words}</strong>：{e.observation}。{e.advice}
          {start == null || !Number.isFinite(start) || start < 0 ? ' · 无可靠时间定位' :
            <button type="button" className="text-link" data-audio-seek={start} onClick={() => onSeek(start)}>
              约 {start}–{e.endSeconds} 秒
            </button>}
        </li>
      })}</ul>
    </div>)}
  </>
}

export function SoundResult({ feedback, metrics, scope, message, onSeek, onTranscript }: SoundResultProps) {
  return <>
    <p><strong>声音表现 · {feedback.confidence}置信度</strong></p>
    <p className="notice" role="status">{message}</p>
    <Paragraphs text={feedback.summary} />
    <Dimensions feedback={feedback} onSeek={onSeek} />
    <p>录音时长 {metrics.durationSeconds} 秒。{metrics.wordsPerMinute != null &&
      <>英文语速约 {metrics.wordsPerMinute} 词/分钟（按转写和录音总时长计算）。</>}</p>
    <details><summary>查看模型转写</summary><Paragraphs text={feedback.transcript} /></details>
    {feedback.transcript && <button className="btn secondary" type="button" data-audio-use-transcript=""
      onClick={onTranscript}>填入内容质量作答框</button>}
    <Points values={feedback.practice} />
    <p>{scope}</p>
  </>
}

export type SoundActions = {
  analyze: () => void
  refresh: () => void
  subscribe: (listener: () => void) => () => void
  canAnalyze: () => boolean
}
function SoundAnalysis({ analyze, refresh, subscribe, canAnalyze }: SoundActions) {
  const enabled = useSyncExternalStore(subscribe, canAnalyze, () => false)
  return <div className="flow-space">
    <p>实验性语音测评：直接听原音，五项各 20 分，仅供练习，不等同于官方雅思评分。支持 1–300 秒、10 MB 以内的 16 位 PCM WAV。</p>
    <p id="oral-analysis-format" className="notice" role="status" hidden />
    <p id="oral-analysis-config" role="status">正在读取音频配置…</p>
    <label className="hub-check"><input type="checkbox" id="oral-analysis-consent" />
      我同意将本段录音和口试题目发送给上述服务商分析，可能产生 API 费用。网站可删除本地录音及语音结果，服务商留存以其政策为准。
    </label>
    <div className="toolbar">
      <button className="btn secondary" type="button" data-audio-analyze="" disabled={!enabled} onClick={analyze}>分析录音与转写</button>
      <button className="btn secondary" type="button" data-audio-refresh="" onClick={refresh}>刷新配置 / 已有结果</button>
    </div>
    <div id="oral-analysis-result" aria-live="polite" />
  </div>
}

type SoundProps = { guest: boolean; audioId?: string | null; actions?: SoundActions }
export function SoundPanel({ guest, audioId, actions }: SoundProps) {
  return <section className="hub-panel flow-space" aria-labelledby="hub-oral-sound-title">
    <h3 id="hub-oral-sound-title">声音表现</h3>
    {guest ? <p className="hub-form-note">登录后可录音、查看发音与流利度反馈。</p> : <>
      <div className="oral-audio-panel">
        <div className="toolbar">
          <button type="button" className="btn secondary" data-hub="oral-record" id="hub-record-button">开始录音</button>
          <button type="button" className="btn secondary" data-hub="oral-record-stop" id="hub-record-stop" disabled>结束并试听</button>
        </div>
        <label className="hub-check"><input id="hub-audio-convert" type="checkbox" defaultChecked />上传时在本机生成 WAV 副本（最长 5 分钟）</label>
        <label>选择录音（最多 20 MB）<input id="hub-oral-audio" type="file" accept="audio/*,.m4a,.mp3,.wav,.ogg,.webm" /></label>
        <p className="hub-form-note">确认上传前只在本页试听。上传到个人账户后可以关联作答，语音测评需单独同意。</p>
        <section id="oral-local-clip" aria-label="待上传的录音" hidden>
          <h4>本页试听</h4><p />
          <audio controls preload="metadata" aria-label="试听本地录音" />
          <div className="toolbar">
            <button type="button" className="btn primary" data-hub="send-oral">确认上传</button>
            <button type="button" className="btn secondary" data-hub="download-oral">下载到本机</button>
            <button type="button" className="text-link" data-hub="discard-oral">放弃此段</button>
          </div>
        </section>
        <audio id="hub-oral-player" hidden={!audioId} controls preload="none" aria-label="已保存的录音"
          src={audioId ? '/api/oral-audio?id=' + encodeURIComponent(audioId) : undefined} />
        <button className="text-link" type="button" data-hub="delete-oral-audio" hidden={!audioId}>删除本段录音</button>
        <p id="hub-audio-status" className="hub-form-note" role="status">{audioId ? '录音已关联，可回放。' : '录音上传后还需保存作答。'}</p>
      </div>
      {actions && <SoundAnalysis {...actions} />}
    </>}
  </section>
}
