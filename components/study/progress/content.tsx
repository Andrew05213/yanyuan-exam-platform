import { Fragment, type ReactNode } from 'react'

const entities = new Map(Object.entries({
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0',
  times: '×', divide: '÷', le: '≤', ge: '≥', ne: '≠', pi: 'π', radic: '√', plusmn: '±',
  mdash: '—', ndash: '–', hellip: '…', ldquo: '“', rdquo: '”', lsquo: '‘', rsquo: '’',
}))

function decode(text: string) {
  return text.replace(/&(#\d+|#x[\da-f]+|[a-z]+);/gi, (whole: string, name: string) => {
    if (name[0] !== '#') return entities.get(name) ?? whole
    const hex = name[1]?.toLowerCase() === 'x'
    const code = Number.parseInt(name.slice(hex ? 2 : 1), hex ? 16 : 10)
    return code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff)
      ? String.fromCodePoint(code)
      : '�'
  })
}

// Formula images are local, static SVGs. Never forward the original tag,
// attributes, CSS, URLs or event handlers from a saved question.
function Formula({ attributes }: { attributes: string }) {
  const attrs = new Map<string, string>()
  for (const match of attributes.matchAll(/([^\s"'=<>/]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>]+))/g)) {
    const name = match[1].toLowerCase()
    if (!attrs.has(name)) attrs.set(name, decode(match[2] ?? match[3] ?? match[4] ?? ''))
  }
  const src = attrs.get('src') ?? ''
  const alt = attrs.get('alt') ?? ''
  if (!/^math\/[a-f0-9]+\.svg$/.test(src)) return alt
  const style: { width?: string; height?: string } = {}
  for (const rule of (attrs.get('style') ?? '').split(';')) {
    const size = /^\s*(width|height)\s*:\s*((?:\d+\.?\d*|\.\d+)em)\s*$/i.exec(rule)
    if (size) style[size[1].toLowerCase() === 'width' ? 'width' : 'height'] = size[2]
  }
  return (
    <picture>
      <source type="image/svg+xml" srcSet={src} />
      <img className="formula" src={src} alt={alt} style={style} />
    </picture>
  )
}

const inline = ['span', 'strong', 'b', 'em', 'i', 'sub', 'sup'] as const
type Inline = typeof inline[number]
type Frame = { tag: Inline; children: ReactNode[]; key: number }

// Tokenize the supported inline vocabulary only. Untrusted strings become
// React text children. No DOM parser, resource loads, or HTML sinks are needed.
export function RichText({ html, text }: { html?: string | null; text?: string | null }) {
  if (typeof html !== 'string' || !html) return String(text ?? '')
  const root: ReactNode[] = []
  const stack: Frame[] = []
  const append = (part: ReactNode) => (stack.at(-1)?.children ?? root).push(part)
  const close = () => {
    const frame = stack.pop()
    if (!frame) return
    const Tag = frame.tag
    append(<Tag key={frame.key}>{frame.children}</Tag>)
  }
  let offset = 0
  for (const match of html.matchAll(/<(\/?)([a-z][\w:-]*)\b((?:[^<>"']|"[^"]*"|'[^']*')*)>/gi)) {
    if (match.index > offset) append(decode(html.slice(offset, match.index)))
    offset = match.index + match[0].length
    const name = match[2].toLowerCase()
    if (match[1]) {
      if (stack.at(-1)?.tag === name) close()
      continue
    }
    if (name === 'br') append(<br key={match.index} />)
    else if (name === 'img') append(<Formula key={match.index} attributes={match[3]} />)
    else {
      const tag = inline.find(tag => tag === name)
      if (tag && stack.length < 32) stack.push({ tag, key: match.index, children: [] })
    }
  }
  if (offset < html.length) append(decode(html.slice(offset)))
  while (stack.length) close()
  return <>{root}</>
}

export function Paragraphs({ text, className }: { text?: string | null; className?: string }) {
  return String(text ?? '').split(/\n\s*\n/).map((paragraph, index) => (
    <p className={className} key={index}>
      {paragraph.split('\n').map((line, i) => (
        <Fragment key={i}>{i > 0 && <br />}{line}</Fragment>
      ))}
    </p>
  ))
}
