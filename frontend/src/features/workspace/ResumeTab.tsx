import { FormEvent, useEffect, useState } from 'react'
import AutoGrowTextarea from '../../components/AutoGrowTextarea'
import type { ResumeDraft } from '../../types'

const emptyResume: ResumeDraft = { name: '', email: '', role: '', experience: '', skills: '' }
type UploadedResume = { id: number; title: string; size: number; uploadedAt: string }
type Profile = { summary: string; skills: string[]; roles: string[]; interests: string[]; searchTerms: string[]; locations: string[]; remoteOnly: boolean; salaryMin: number }
type PreferenceState = { name: string; enabled: boolean; profile: Profile; messages: {role:string;content:string}[]; resumeId?: number }
const emptyProfile: Profile = { summary: '', skills: [], roles: [], interests: [], searchTerms: [], locations: [], remoteOnly: false, salaryMin: 0 }
function normalizePreferences(value: PreferenceState): PreferenceState {
  return { ...value, name: value.name || 'Предпочтения', profile: { ...emptyProfile, ...(value.profile || {}), skills: value.profile?.skills || [], roles: value.profile?.roles || [], interests: value.profile?.interests || [], searchTerms: value.profile?.searchTerms || [], locations: value.profile?.locations || [] }, messages: value.messages || [] }
}
const accepted = '.pdf,.doc,.docx,.md,.markdown,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/markdown,text/plain'

async function readJSON<T>(response: Response): Promise<T> {
  const body = await response.text()
  try { return JSON.parse(body) as T }
  catch {
    if (response.status === 504) throw new Error('Локальная модель не успела обработать резюме. Попробуйте ещё раз через минуту.')
    throw new Error(`Сервер вернул неожиданный ответ (HTTP ${response.status}). Проверьте, что API Jobly запущен и обновлён.`)
  }
}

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
  const [preferences, setPreferences] = useState<PreferenceState>({ name: 'Предпочтения', enabled: false, profile: emptyProfile, messages: [] })
  const [answer, setAnswer] = useState('')
  const [assistantBusy, setAssistantBusy] = useState(false)

  useEffect(() => {
    try { setDraft(readResumeDraft()) } catch { setMessage('Не удалось прочитать черновик. Его можно заполнить заново.') }
    fetch('/api/v1/resumes').then(async (response) => {
      if (!response.ok) throw new Error('Не удалось загрузить список резюме')
      setFiles(await readJSON<UploadedResume[]>(response))
    }).catch(() => setMessage('Не удалось загрузить список файлов резюме.'))
    fetch('/api/v1/preferences').then(async response => { if (!response.ok) throw new Error(); setPreferences(normalizePreferences(await response.json() as PreferenceState)) }).catch(() => undefined)
  }, [])

  async function analyzeResume(id: number) {
    setAssistantBusy(true); setMessage('Отправляем резюме локальной модели для анализа…')
    try {
      const response = await fetch(`/api/v1/resumes/${id}/analyze`, { method: 'POST' })
      const result = await readJSON<{ preferences?: PreferenceState; error?: string }>(response)
      if (!response.ok || !result.preferences) throw new Error(result.error || 'Не удалось проанализировать резюме')
      setPreferences(normalizePreferences(result.preferences)); setMessage('Черновик профиля готов. Проверьте его и ответьте на вопрос модели.')
      window.dispatchEvent(new Event('jobly-preferences-updated'))
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Ошибка анализа резюме') }
    finally { setAssistantBusy(false) }
  }

  async function sendAnswer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!answer.trim()) return
    setAssistantBusy(true)
    try {
      const response = await fetch('/api/v1/preferences/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ answer }) })
      const result = await readJSON<{ preferences?: PreferenceState; error?: string }>(response)
      if (!response.ok || !result.preferences) throw new Error(result.error || 'Не удалось отправить ответ')
      setPreferences(normalizePreferences(result.preferences)); setAnswer('')
      window.dispatchEvent(new Event('jobly-preferences-updated'))
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Ошибка связи с моделью') }
    finally { setAssistantBusy(false) }
  }

  async function savePreferences(patch: Partial<PreferenceState>) {
    const response = await fetch('/api/v1/preferences', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: patch.name ?? preferences.name, enabled: patch.enabled ?? preferences.enabled, profile: patch.profile ?? preferences.profile }) })
    const result = await readJSON<PreferenceState & { error?: string }>(response)
    if (!response.ok) { setMessage(result.error || 'Не удалось сохранить фильтр'); return }
    setPreferences(normalizePreferences(result))
    window.dispatchEvent(new Event('jobly-preferences-updated'))
  }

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
      const result = await readJSON<UploadedResume & { error?: string }>(response)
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
      <label>Опыт и проекты<AutoGrowTextarea value={draft.experience} onChange={(event) => update('experience', event.target.value)} rows={3} maxLength={4000} placeholder="Опишите учебные проекты, задачи и результаты"/></label>
      <label>Навыки<AutoGrowTextarea value={draft.skills} onChange={(event) => update('skills', event.target.value)} rows={2} maxLength={2000} placeholder="Например: TypeScript, React, Git"/></label>
      <button className="search-button">Сохранить черновик <span>→</span></button>
      {message && <p className="resume-message" role="status">{message}</p>}
    </form>

    <div className="resume-panels-grid">
    <section className="resume-files">
      <div><h2>Файл резюме</h2><p>PDF, DOC, DOCX или Markdown (MD), до 12 МБ.</p></div>
      <form className="resume-upload" onSubmit={upload}>
        <label className="resume-file-picker">Выберите файл<input aria-label="Файл резюме" type="file" name="file" accept={accepted} required /></label>
        <button className="search-button" disabled={uploading}>{uploading ? 'Загрузка…' : 'Загрузить резюме'} <span>↑</span></button>
      </form>
      {files.length > 0 && <ul className="resume-file-list">{files.map((file) => <li key={file.id}><span className="resume-file-icon" aria-hidden="true">▤</span><span className="resume-file-name"><strong>{file.title}</strong><small>{formatSize(file.size)} · {new Date(file.uploadedAt).toLocaleDateString('ru-RU')}</small></span><button type="button" className="resume-analyze" disabled={assistantBusy} onClick={() => analyzeResume(file.id)}>Подобрать вакансии</button><a href={`/api/v1/resumes/${file.id}/download`}>Скачать</a></li>)}</ul>}
    </section>

    <section className="resume-files preference-panel">
      <div><h2>Подбор по вашим предпочтениям</h2><p>Резюме и ответы анализирует локальная модель. Перед подбором проверьте и поправьте профиль.</p></div>
      {preferences.messages.length > 0 && <div className="preference-chat" aria-live="polite">{preferences.messages.map((item, index) => <p className={item.role === 'assistant' ? 'assistant-message' : 'user-message'} key={index}><strong>{item.role === 'assistant' ? 'Jobly' : 'Вы'}:</strong> {item.content}</p>)}</div>}
      {preferences.resumeId && <form className="preference-answer" onSubmit={sendAnswer}><label>Ваш ответ<AutoGrowTextarea value={answer} onChange={event => setAnswer(event.target.value)} maxLength={2000} rows={2} placeholder="Напишите, какие задачи вам интересны"/></label><button className="search-button" disabled={assistantBusy || !answer.trim()}>Ответить модели</button></form>}
      {preferences.profile.searchTerms.length > 0 && <div className="preference-editor">
        <label>Название фильтра<input value={preferences.name} maxLength={80} onChange={event => setPreferences(p => ({...p,name:event.target.value}))}/></label>
        <label>Должности и навыки для поиска<input value={preferences.profile.searchTerms.join(', ')} onChange={event => setPreferences(p => ({...p,profile:{...p.profile,searchTerms:event.target.value.split(',').map(x=>x.trim()).filter(Boolean)}}))}/></label>
        <p>{preferences.profile.summary}</p>
        <button type="button" className="search-button" onClick={() => void savePreferences({})}>Сохранить фильтр</button>
        <label className="preference-toggle"><input type="checkbox" checked={preferences.enabled} onChange={event => void savePreferences({enabled:event.target.checked})}/> Включить подбор «{preferences.name}» на главной</label>
      </div>}
    </section>
    </div>
  </section>
}
