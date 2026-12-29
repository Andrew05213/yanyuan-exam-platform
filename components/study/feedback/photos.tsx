import { useRef, useState, type PointerEvent } from 'react'
import type { Essay, EssayImage } from './writing-types'

type Source = { src: string; mime?: string; alt: string; id?: string; lazy?: boolean }
// Local object URLs and account-bound originals must stay in the browser.
// The original pixel dimensions are also used for the OCR overlay and crop coordinates.
function PrivatePhoto({ src, mime, alt, id, lazy }: Source) {
  return <picture>
    {mime && ['image/jpeg', 'image/png', 'image/webp'].includes(mime) && <source type={mime} srcSet={src} />}
    <img id={id} src={src} alt={alt} loading={lazy ? 'lazy' : 'eager'} />
  </picture>
}

export function EssayPhotosPanel({ draft }: { draft: Essay }) {
  const locked = !!draft.firstReview
  return <details id="essay-pictures" className="flow-photo-panel writing-details" open={!!draft.images.length}>
    <summary id="essay-pictures-summary">照片与文字识别 · {draft.images.length} / 12 页</summary>
    <p>单张不超过 8 MB。确认后保存至个人账号，识别在当前浏览器完成。</p>
    <div className="toolbar no-print">
      <button type="button" className="btn secondary" data-flow="essay-gallery" disabled={locked}>选择照片</button>
      <button type="button" className="btn secondary" data-flow="essay-camera" disabled={locked}>拍照</button>
    </div>
    <input id="essay-photo-files" type="file" accept="image/jpeg,image/png,image/webp" multiple hidden />
    <input id="essay-camera-file" type="file" accept="image/*" capture="environment" hidden />
    <div id="essay-local-photos" hidden />
    <p className="hub-form-note" id="essay-photo-note" role="status" />
    <div className="flow-photo-list" id="essay-photos" />
    <dialog className="essay-crop-dialog" id="essay-crop-dialog" aria-label="框选保留区域" />
    <div className="flow-ocr-controls no-print">
      <label>文字类型<select id="essay-language">
        <option value="eng">英语</option><option value="both">中文与英语</option>
      </select></label>
      <button type="button" className="btn primary" data-flow="ocr-essay" id="essay-ocr-button"
        disabled={locked || !draft.images.length}>识别照片文字</button>
      <button type="button" className="btn ghost" data-flow="cancel-ocr" id="essay-ocr-cancel" hidden>停止识别</button>
    </div>
    <div id="essay-ocr-progress" className="hub-form-note" role="status" />
    <section id="essay-ocr-preview" hidden>
      <h3>待核对的识别结果</h3>
      <p>识别结果尚未写入原稿。应用后请逐字确认。手写和混排文字可能出现识别错误。</p>
      <textarea id="essay-ocr-output" aria-label="识别建议" rows={8} readOnly />
      <div className="toolbar">
        <button type="button" className="btn primary" data-flow="essay-ocr-use">应用到原稿</button>
        <button type="button" className="btn secondary" data-flow="essay-ocr-drop">保留手动原稿</button>
      </div>
    </section>
    <button type="button" className="text-link" data-flow="restore-transcription"
      hidden={locked || !draft.previousTranscription}>恢复应用识别结果前的文字</button>
    <p>请对照原图核对。看不清处标记 [辨认不清]。</p>
  </details>
}

type LocalProps = {
  items: { id: string; name: string; src: string; mime: string }[]
  busy: boolean
  uploading: boolean
  retry: boolean
  replace: boolean
}
export function StagedPhotos({ items, busy, uploading, retry, replace }: LocalProps) {
  const action = uploading ? '保存中…' : retry ? '重试未确认的照片' :
    replace ? '上传并替换本页' : '确认上传 ' + items.length + ' 张'
  return <>
    <h3>本机预览</h3>
    <div className="essay-film">
      {items.map((item) => <figure key={item.id}>
        {item.src.startsWith('blob:') && <PrivatePhoto src={item.src} mime={item.mime} alt="" />}
        <figcaption>{item.name}</figcaption>
      </figure>)}
    </div>
    <p>只向本账号上传所选照片。上传后请保存原稿，完成档案关联。</p>
    <div className="toolbar">
      <button type="button" data-flow="essay-send" className="btn primary" disabled={busy}>{action}</button>
      <button type="button" data-flow="essay-discard" className="btn secondary" disabled={busy}>取消</button>
    </div>
  </>
}

type ImagesProps = {
  image?: EssayImage
  index: number
  count: number
  locked: boolean
  history: boolean
}
const fileURL = (id: string) => '/api/attachments?id=' + encodeURIComponent(id)
export function EssayImages({ image, index, count, locked, history }: ImagesProps) {
  return <>
    {!image ? <div className="flow-photo-empty"><span aria-hidden="true">▧</span><p>上传原稿照片<br />也可以直接粘贴文字</p></div> :
      <figure className="essay-page" key={image.id}>
        <div className="essay-page-tools">
          <button type="button" className="btn secondary" data-flow="essay-prev" disabled={index === 0}>上一页</button>
          <span>第 {index + 1} / {count} 页</span>
          <button type="button" className="btn secondary" data-flow="essay-next" disabled={index === count - 1}>下一页</button>
        </div>
        <div className="essay-image-wrap">
          <a href={fileURL(image.id)} target="_blank" rel="noopener noreferrer">
            <PrivatePhoto id="essay-page-image" src={fileURL(image.id)} mime={image.mime} alt={'原稿第 ' + (index + 1) + ' 页'} lazy />
          </a>
          <span className="essay-ocr-highlight" hidden />
        </div>
        <figcaption>{image.filename || '照片'} {!locked &&
          <button type="button" className="text-link" data-flow="remove-essay-image" data-index={index}>移除</button>}
        </figcaption>
        {!locked && <>
          <div className="essay-page-tools">
            <button type="button" className="btn secondary" data-flow="essay-rotate">顺时针旋转 90°</button>
            <button type="button" className="btn secondary" data-flow="essay-crop-select">框选裁剪</button>
            <button type="button" className="btn secondary" data-flow="essay-crop">按比例裁剪</button>
          </div>
          <p className="hub-form-note">处理后请重新识别并核对文字。</p>
        </>}
        {!!image.ocrLines?.length && <details>
          <summary>按识别行定位（请核对）</summary>
          <div className="essay-ocr-lines">{image.ocrLines.map((line, i) => (
            <button type="button" className="text-link" data-flow="essay-ocr-line" key={i} data-index={i}>{line.text}</button>
          ))}</div>
        </details>}
        {typeof image.ocrText === 'string' && <details>
          <summary>查看本页原始识别结果</summary><p className="essay-page-text">{image.ocrText}</p>
        </details>}
      </figure>}
    {history && !locked && <button className="text-link" type="button" data-flow="undo-photo">撤销上次照片改动</button>}
  </>
}

type Point = { x: number; y: number }
type Area = Point & { w: number; h: number }
type CropProps = {
  image: EssayImage
  onCancel: () => void
  onApply: (margins: [number, number, number, number]) => void
}
function coordinates(event: PointerEvent<HTMLDivElement>): Point | null {
  const image = event.currentTarget.querySelector('img')
  if (!image?.complete || !image.naturalWidth) return null
  const bounds = image.getBoundingClientRect()
  if (!bounds.width || !bounds.height) return null
  const clamp = (value: number) => Math.max(0, Math.min(1, value))
  return {
    x: clamp((event.clientX - bounds.left) / bounds.width),
    y: clamp((event.clientY - bounds.top) / bounds.height),
  }
}

export function PhotoCrop({ image, onCancel, onApply }: CropProps) {
  const start = useRef<(Point & { pointer: number }) | null>(null)
  const [area, select] = useState<Area>()
  function begin(event: PointerEvent<HTMLDivElement>) {
    const point = coordinates(event)
    if (!point || start.current) return
    event.preventDefault()
    start.current = { ...point, pointer: event.pointerId }
    event.currentTarget.setPointerCapture(event.pointerId)
    select(undefined)
  }
  function draw(event: PointerEvent<HTMLDivElement>) {
    const origin = start.current
    if (origin?.pointer !== event.pointerId) return
    const point = coordinates(event)
    if (point) select({
      x: Math.min(point.x, origin.x), y: Math.min(point.y, origin.y),
      w: Math.abs(point.x - origin.x), h: Math.abs(point.y - origin.y),
    })
  }
  function finish(event: PointerEvent<HTMLDivElement>) {
    if (start.current?.pointer !== event.pointerId) return
    draw(event)
    start.current = null
  }
  function cancel(event: PointerEvent<HTMLDivElement>) {
    if (start.current?.pointer === event.pointerId) {
      start.current = null
      select(undefined)
    }
  }
  const valid = area && area.w >= 0.1 && area.h >= 0.1
  function apply() {
    if (!area || !valid) return
    const { x, y, w, h } = area
    onApply([y * 100, (1 - x - w) * 100, (1 - y - h) * 100, x * 100])
  }
  return <>
    <h2 id="essay-crop-title">框选保留区域</h2>
    <p>在图片上拖动选择要保留的区域；也可使用按比例裁剪。</p>
    <div className="essay-crop-surface" onPointerDown={begin} onPointerMove={draw} onPointerUp={finish} onPointerCancel={cancel}>
      <PrivatePhoto src={fileURL(image.id)} mime={image.mime} alt="拖动选择保留区域" />
      <span className="essay-crop-selection" hidden={!area} style={area ? {
        left: area.x * 100 + '%', top: area.y * 100 + '%', width: area.w * 100 + '%', height: area.h * 100 + '%',
      } : undefined} />
    </div>
    <p className="hub-form-note" role="status">{!area ? '请拖动选择区域。' : valid ? '选区可以应用。' : '请至少保留原图宽度与高度的 10%。'}</p>
    <div className="toolbar">
      <button type="button" className="btn secondary" data-crop-cancel="" onClick={onCancel}>取消</button>
      <button type="button" className="btn primary" data-crop-apply="" disabled={!valid} onClick={apply}>应用选区</button>
    </div>
  </>
}
