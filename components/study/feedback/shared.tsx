import { Fragment } from 'react'

export type Choice = { id: string; label: string }

export function Options({ values }: { values: Choice[] }) {
  return <>{values.map(({ id, label }) => <option value={id} key={id}>{label}</option>)}</>
}

export function Lines({ text }: { text?: string }) {
  return <>{String(text ?? '').split('\n').map((line, i) => (
    <Fragment key={i}>{i > 0 && <br />}{line}</Fragment>
  ))}</>
}

// Stored manuscripts and feedback are plain text, including any angle brackets.
export function Paragraphs({ text }: { text?: string }) {
  return <>{String(text ?? '').split(/\n\s*\n/).map((p, i) => <p key={i}><Lines text={p} /></p>)}</>
}

export function Steps({ values }: { values?: string[] }) {
  return <ol>{values?.map((value, i) => <li key={i}>{value}</li>)}</ol>
}

export function Points({ values }: { values?: string[] }) {
  return <ul>{values?.map((value, i) => <li key={i}>{value}</li>)}</ul>
}
