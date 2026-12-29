declare const ExamImports: { docxText: (f: File) => Promise<string> }
declare const readExamPdf: (f: File, options: object) => Promise<string[]>
async function script(path: string) {
  if (document.querySelector('script[data-ready="' + path + '"]')) return
  await new Promise<void>((ok, fail) => {
    const el = document.createElement('script')
    el.src = path
    el.onload = () => {
      el.dataset.ready = path
      ok()
    }
    el.onerror = () => {
      el.remove()
      fail(Error('文件提取组件加载失败。'))
    }
    document.head.appendChild(el)
  })
}
export async function extractText(file: File, say: (message: string) => void) {
  if (!file.size || file.size > 8 * 1024 * 1024) throw Error('文件为空或超过 8 MB。')
  const format = file.name.split('.').pop()?.toLowerCase()
  let content = '',
    manual = false
  if (format === 'txt') {
    try {
      content = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer())
    } catch {
      throw Error('TXT 编码无效，请另存为 UTF-8。')
    }
  } else if (format === 'docx') {
    await script('/exam-imports.js')
    content = await ExamImports.docxText(file)
  } else if (format === 'pdf') {
    await script('/exam-pdf.js')
    const scanned = new Error('scanned page')
    try {
      content = (
        await readExamPdf(file, {
          signal: new AbortController().signal,
          progress: say,
          recognize: () => {
            throw scanned
          },
        })
      ).join('\n\n')
    } catch (e) {
      if (e !== scanned) throw e
      manual = true
    }
  } else throw Error('仅支持 TXT、DOCX、PDF。')
  if (!manual && (!content.trim() || content.length > 256000 || content.includes('\0')))
    throw Error('提取文字为空、含二进制内容或超过 256,000 个 UTF-16 码元。')
  return { content, format, manual }
}
