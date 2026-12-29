import { useState } from 'react'
import { researchRequest, researchActive } from '@/lib/research-session'
import { type Material } from './materials'
import { toast } from 'sonner'
import type { StudyLibrary } from './use-study-library'
import type { StudyNavigation } from './use-study-navigation'
const newMaterial = (): Material => ({
  id: 'material_' + crypto.randomUUID(),
  title: '',
  author: '',
  era: '近现代',
  theme: '',
  brief: '',
  guide: '',
  question: '',
  angles: [],
  source: '',
  sourceName: '',
  languageId: 'unknown',
  originalTitle: '',
  originalAuthor: '',
  period: '',
  genre: '未分类',
  category: '文学',
})
type Dialog = { kind: 'library' | 'interview' | 'delete'; work: Material }
export type MaterialEditor = ReturnType<typeof useMaterialEditor>
export function useMaterialEditor(
  { setMaterials, writable }: StudyLibrary,
  saved: StudyNavigation['saved'],
) {
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const [materialBusy, setMaterialBusy] = useState(false)
  const [materialError, setMaterialError] = useState('')
  function show(kind: Dialog['kind'], work: Material) {
    setMaterialError('')
    setDialog({ kind, work: { ...work, angles: [...work.angles] } })
  }
  function close(next: boolean) {
    if (!next && !materialBusy) {
      setDialog(null)
      setMaterialError('')
    }
  }
  function update(work: Material) {
    if (dialog) setDialog({ ...dialog, work })
  }
  async function submit() {
    if (!writable || !dialog || materialBusy) return
    const { kind, work: candidate } = dialog
    if (kind === 'interview' && !candidate.question.trim()) {
      setMaterialError('请填写面试讨论题')
      return
    }
    setMaterialBusy(true)
    setMaterialError('')
    try {
      if (kind === 'delete') {
        const r = await researchRequest('/api/literature/materials', {
          method: 'DELETE',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: candidate.id }),
        })
        if (!r.ok) {
          const data = (await r.json()) as { error?: string }
          throw new Error(data.error || '删除失败，请重试')
        }
        if (!researchActive()) return
        setMaterials((prev) => prev.filter((w) => w.id !== candidate.id))
        toast.success('文学资料已删除')
      } else {
        const r = await researchRequest('/api/literature/materials', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(candidate),
        })
        const data = (await r.json()) as Material & { error?: string }
        if (!r.ok) throw new Error(data.error || '保存失败，请重试')
        if (!researchActive()) return
        setMaterials((prev) => {
          const exists = prev.some((w) => w.id === data.id)
          return exists ? prev.map((w) => (w.id === data.id ? data : w)) : [...prev, data]
        })
        saved(kind, data)
        toast.success(kind === 'interview' ? '面试题已保存' : '文学资料已保存')
      }
      setDialog(null)
    } catch (error) {
      setMaterialError(error instanceof Error ? error.message : '操作失败，请重试')
    } finally {
      setMaterialBusy(false)
    }
  }
  function create(language: string) {
    show('library', { ...newMaterial(), languageId: language || 'unknown' })
  }
  return { dialog, materialBusy, materialError, show, create, update, close, submit }
}
