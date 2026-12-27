import { FormEvent, useEffect, useRef, useState } from 'react'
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
  const [draftMessage, setDraftMessage] = useState('')
  const [message, setMessage] = useState('')
  const [files, setFiles] = useState<UploadedResume[]>([])
  const [uploading, setUploading] = useState(false)
  const [preferences, setPreferences] = useState<PreferenceState>({ name: 'Предпочтения', enabled: false, profile: emptyProfile, messages: [] })
  const [answer, setAnswer] = useState('')
  const chat = useRef<HTMLDivElement>(null)
  const [chatError, setChatError] = useState('')
  const [filename, setFilename] = useState('')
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
    setAssistantBusy(true)
    setChatError('')
    try {
      const response = await fetch(`/api/v1/resumes/${id}/analyze`, { method: 'POST' })
      const result = await readJSON<{ preferences?: PreferenceState; error?: string }>(response)
      if (!response.ok || !result.preferences) throw new Error(result.error || 'Не удалось проанализировать резюме')
      setPreferences(normalizePreferences(result.preferences)); setMessage('')
      window.dispatchEvent(new Event('jobly-preferences-updated'))
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Ошибка анализа резюме') }
    finally { setAssistantBusy(false) }
  }

  async function sendAnswer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!answer.trim()) return
    setAssistantBusy(true)
    setChatError('')
    try {
      const response = await fetch('/api/v1/preferences/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ answer }) })
      const result = await readJSON<{ preferences?: PreferenceState; error?: string }>(response)
      if (!response.ok || !result.preferences) throw new Error(result.error || 'Не удалось отправить ответ')
      setPreferences(normalizePreferences(result.preferences)); setAnswer('')
      window.dispatchEvent(new Event('jobly-preferences-updated'))
    } catch (error) { setChatError(error instanceof Error ? error.message : 'Ошибка связи с моделью') }
    finally { setAssistantBusy(false) }
  }

  function update<K extends keyof ResumeDraft>(key: K, value: ResumeDraft[K]) {
    setDraft((current) => ({ ...current, [key]: value }))
    setDraftMessage('')
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    try { window.localStorage.setItem('jobly-resume-draft', JSON.stringify(draft)); setDraftMessage('Черновик сохранён в этом браузере.') }
    catch { setDraftMessage('Не удалось сохранить черновик. Проверьте свободное место в браузере.') }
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
      setFiles((current) => [result, ...current]); form.reset(); setFilename(''); setMessage('Резюме загружено и сохранено в вашем аккаунте.')
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Не удалось загрузить резюме.') }
    finally { setUploading(false) }
  }

  useEffect(() => {
    if (chat.current) chat.current.scrollTop = chat.current.scrollHeight
  }, [preferences.messages, assistantBusy])

  function prepareReview() {
    const details = [draft.role, draft.experience, draft.skills].map(value => value.trim()).filter(Boolean)
    const request = 'Помоги улучшить формулировки в резюме для этой роли. Используй только мои факты.\n'
    setAnswer((request + details.join('\n')).slice(0, 2000))
    document.getElementById('career-message')?.focus()
  }

  const profile = preferences.profile
  async function showMatches(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    const readList = (name: string) => String(fields.get(name) || '').split(',').map(term => term.trim()).filter(Boolean)
    const searchTerms = readList('terms')
    if (!searchTerms.length) {
      setChatError('Введите хотя бы один навык или должность для поиска.')
      return
    }
    const updated = { ...profile, searchTerms, remoteOnly: fields.has('remote'), salaryMin: Number(fields.get('salary')) }
    setAssistantBusy(true)
    setChatError('')
    try {
      const response = await fetch('/api/v1/preferences', {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ enabled: true, profile: updated }),
      })
      if (!response.ok) throw new Error()
      window.location.assign('/')
    } catch {
      setChatError('Не удалось включить подбор. Попробуйте ещё раз.')
      setAssistantBusy(false)
    }
  }

  return <section className="workspace-content">
    <h1>Моё резюме</h1>
    <div id="matching" className="resume-panels-grid">
    <div className="resume-library">
    <section className="resume-files">
      <div><h2>Файлы резюме</h2><p>Файл доступен только вам. PDF, DOC, DOCX или Markdown (MD), до 12 МБ.</p></div>
      <form className="resume-upload" onSubmit={upload}>
        <label className="resume-file-picker">{filename || 'Выберите файл'}<input onChange={event => setFilename(event.target.files?.[0]?.name || '')} aria-label="Файл резюме" type="file" name="file" accept={accepted} required /></label>
        <button className="search-button" disabled={uploading || !filename}>{uploading ? 'Загрузка…' : 'Загрузить резюме'} <span>↑</span></button>
      </form>
      {files.length > 0 && <ul className="resume-file-list">{files.map((file) => <li key={file.id}><span className="resume-file-icon" aria-hidden="true">▤</span><span className="resume-file-name"><strong>{file.title}</strong><small>{formatSize(file.size)} · {new Date(file.uploadedAt).toLocaleDateString('ru-RU')}</small></span><button type="button" className="resume-analyze" disabled={assistantBusy} onClick={() => analyzeResume(file.id)}>Разобрать с ИИ</button><a href={`/api/v1/resumes/${file.id}/download`}>Скачать</a></li>)}</ul>}
      {message && <p className="resume-message" role="status">{message}</p>}
    </section>

      {profile.searchTerms.length > 0 && <div className="career-profile resume-files">
        <h2>Подбор вакансий</h2>
        <p>Проверьте параметры, которые предложил помощник. Для поиска достаточно совпадения по одной фразе.</p>
        <form className="match-options" onSubmit={showMatches} key={JSON.stringify(profile)}>
          <label>Должности и навыки через запятую
            <textarea name="terms" rows={2} defaultValue={profile.searchTerms.join(', ')} maxLength={1000} required/>
          </label>
          <label>Зарплата от, ₽<input name="salary" type="number" defaultValue={profile.salaryMin || ''} min="0" max="100000000" placeholder="Не важно"/></label>
          <label><input type="checkbox" name="remote" defaultChecked={profile.remoteOnly}/> Только удалённо</label>
          <button className="search-button" disabled={assistantBusy}>Показать вакансии →</button>
        </form>
      </div>}
    </div>
    <section className="resume-files preference-panel">
      <h2>Карьерный помощник</h2>
      <div className="career-chat" ref={chat} role="log" aria-label="Диалог с помощником">
        <p>Какая работа вам интересна? Расскажите, что уже пробовали, или загрузите резюме для разбора.</p>
        {preferences.messages.map((item, index) => <p key={index} data-role={item.role}>
          <strong>{item.role === 'user' ? 'Вы' : 'Jobly'}</strong>
          {item.role === 'assistant' && /:\s*$/.test(item.content)
            ? 'Уточните, какую роль и формат работы вы рассматриваете.' : item.content}
        </p>)}
        {assistantBusy && <p role="status">Обрабатываем запрос…</p>}
      </div>
      <form className="preference-answer" onSubmit={sendAnswer}>
        <label>Сообщение<AutoGrowTextarea id="career-message" value={answer} onChange={event => setAnswer(event.target.value)} maxLength={2000} rows={2} placeholder="Ищу стажировку, делал проекты на React…" disabled={assistantBusy}/></label>
        <button className="search-button" disabled={assistantBusy || !answer.trim()}>Отправить</button>
      </form>
      {chatError && <p role="alert">{chatError}</p>}
    </section>
    </div>

    <h2 className="draft-heading">Черновик резюме</h2>
    <p className="workspace-lead">Соберите здесь опыт и навыки. Черновик хранится в этом браузере. Можно перенести должность, опыт и навыки в чат и проверить текст перед отправкой.</p>
    <form className="resume-form" onSubmit={save}>
      <label>Имя и фамилия<input value={draft.name} onChange={(event) => update('name', event.target.value)} autoComplete="name" required maxLength={120} placeholder="Александр Иванов"/></label>
      <label>Email<input value={draft.email} onChange={(event) => update('email', event.target.value)} type="email" autoComplete="email" required maxLength={255} placeholder="you@example.com"/></label>
      <label>Желаемая должность<input value={draft.role} onChange={(event) => update('role', event.target.value)} required maxLength={120} placeholder="Например, frontend-разработчик"/></label>
      <label>Опыт и проекты<AutoGrowTextarea value={draft.experience} onChange={(event) => update('experience', event.target.value)} rows={3} maxLength={4000} placeholder="Опишите учебные проекты, задачи и результаты"/></label>
      <label>Навыки<AutoGrowTextarea value={draft.skills} onChange={(event) => update('skills', event.target.value)} rows={2} maxLength={2000} placeholder="Например: TypeScript, React, Git"/></label>
      <button className="search-button">Сохранить черновик</button>
      <button className="review-draft" type="button" onClick={prepareReview}
        disabled={assistantBusy || !!answer.trim() || ![draft.role, draft.experience, draft.skills].some(value => value.trim())}>
        Перенести в чат для разбора
      </button>
      {answer.trim() && <small>Перед переносом отправьте или очистите текущее сообщение в чате.</small>}
      {draftMessage && <p className="resume-message" role="status">{draftMessage}</p>}
    </form>
  </section>
}
