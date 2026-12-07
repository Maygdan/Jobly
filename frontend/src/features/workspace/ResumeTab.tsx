import { FormEvent, useEffect, useState } from 'react'
import type { ResumeDraft } from '../../types'

const emptyResume: ResumeDraft = { name: '', email: '', role: '', experience: '', skills: '' }
type UploadedResume = { id: number; title: string; size: number; uploadedAt: string }
const accepted = '.pdf,.doc,.docx,.md,.markdown,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/markdown,text/plain'

function readResumeDraft(): ResumeDraft {
  const raw = window.localStorage.getItem('jobly-resume-draft')
  if (!raw) return emptyResume
  const parsed: unknown = JSON.parse(raw)
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) throw new Error('Invalid saved resume')
  const values = parsed as Record<string, unknown>
  return { name: typeof values.name === 'string' ? values.name : '', email: typeof values.email === 'string' ? values.email : '', role: typeof values.role === 'string' ? values.role : '', experience: typeof values.experience === 'string' ? values.experience : '', skills: typeof values.skills === 'string' ? values.skills : '' }
}

function formatSize(bytes: number) {
  return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} КБ` : `${(bytes / (1024 * 1024)).toFixed(1)} МБ`
}

export default function ResumeTab() {
  const [draft, setDraft] = useState(emptyResume)
  const [message, setMessage] = useState('')
  const [files, setFiles] = useState<UploadedResume[]>([])
  const [uploading, setUploading] = useState(false)

  useEffect(() => {
    try { setDraft(readResumeDraft()) } catch { setMessage('Не удалось прочитать черновик. Его можно заполнить заново.') }
    fetch('/api/v1/resumes').then(async (response) => {
      if (!response.ok) throw new Error('Не удалось загрузить список резюме')
      setFiles(await response.json() as UploadedResume[])
    }).catch(() => setMessage('Не удалось загрузить список файлов резюме.'))
  }, [])

  function update<K extends keyof ResumeDraft>(key: K, value: ResumeDraft[K]) {
    setDraft((current) => ({ ...current, [key]: value }))
    setMessage('')
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    try { window.localStorage.setItem('jobly-resume-draft', JSON.stringify(draft)); setMessage('Черновик сохранён в этом браузере.') }
    catch { setMessage('Не удалось сохранить черновик. Проверьте свободное место в браузере.') }
  }

  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const input = form.elements.namedItem('file') as HTMLInputElement
    const file = input.files?.[0]
    if (!file) return
    setUploading(true); setMessage('')
    try {
      const body = new FormData(); body.append('file', file)
      const response = await fetch('/api/v1/resumes', { method: 'POST', body })
      const result = await response.json() as UploadedResume & { error?: string }
      if (!response.ok) throw new Error(result.error || 'Не удалось загрузить резюме')
      setFiles((current) => [result, ...current]); form.reset(); setMessage('Резюме загружено и сохранено в вашем аккаунте.')
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Не удалось загрузить резюме.') }
    finally { setUploading(false) }
  }

  return <section className="workspace-content">
    <p className="jobs-eyebrow">ВАША ПРОФЕССИОНАЛЬНАЯ ИСТОРИЯ</p>
    <h1>Моё резюме</h1>
    <p className="workspace-lead">Заполните основные данные и загрузите файл резюме — он будет доступен в вашем аккаунте.</p>
    <form className="resume-form" onSubmit={save}>
      <label>Имя и фамилия<input value={draft.name} onChange={(event) => update('name', event.target.value)} autoComplete="name" required maxLength={120} placeholder="Александр Иванов"/></label>
      <label>Email<input value={draft.email} onChange={(event) => update('email', event.target.value)} type="email" autoComplete="email" required maxLength={255} placeholder="you@example.com"/></label>
      <label>Желаемая должность<input value={draft.role} onChange={(event) => update('role', event.target.value)} required maxLength={120} placeholder="Например, frontend-разработчик"/></label>
      <label>Опыт и проекты<textarea value={draft.experience} onChange={(event) => update('experience', event.target.value)} rows={5} maxLength={4000} placeholder="Опишите учебные проекты, задачи и результаты"/></label>
      <label>Навыки<textarea value={draft.skills} onChange={(event) => update('skills', event.target.value)} rows={3} maxLength={2000} placeholder="Например: TypeScript, React, Git"/></label>
      <button className="search-button">Сохранить черновик <span>→</span></button>
      {message && <p className="resume-message" role="status">{message}</p>}
    </form>

    <section className="resume-files">
      <div><h2>Файл резюме</h2><p>PDF, DOC, DOCX или Markdown (MD), до 12 МБ.</p></div>
      <form className="resume-upload" onSubmit={upload}>
        <label className="resume-file-picker">Выберите файл<input aria-label="Файл резюме" type="file" name="file" accept={accepted} required /></label>
        <button className="search-button" disabled={uploading}>{uploading ? 'Загрузка…' : 'Загрузить резюме'} <span>↑</span></button>
      </form>
      {files.length > 0 && <ul className="resume-file-list">{files.map((file) => <li key={file.id}><span className="resume-file-icon" aria-hidden="true">▤</span><span className="resume-file-name"><strong>{file.title}</strong><small>{formatSize(file.size)} · {new Date(file.uploadedAt).toLocaleDateString('ru-RU')}</small></span><a href={`/api/v1/resumes/${file.id}/download`}>Скачать</a></li>)}</ul>}
    </section>
  </section>
}
