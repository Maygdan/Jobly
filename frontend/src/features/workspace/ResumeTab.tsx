import { FormEvent, useEffect, useState } from 'react'
import type { ResumeDraft } from '../../types'

const emptyResume: ResumeDraft = { name: '', email: '', role: '', experience: '', skills: '' }

function readResumeDraft(): ResumeDraft {
  const raw = window.localStorage.getItem('jobly-resume-draft')
  if (!raw) return emptyResume
  const parsed: unknown = JSON.parse(raw)
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new Error('Сохранённый черновик резюме имеет неверный формат')
  }
  const values = parsed as Record<string, unknown>
  return {
    name: typeof values.name === 'string' ? values.name : '',
    email: typeof values.email === 'string' ? values.email : '',
    role: typeof values.role === 'string' ? values.role : '',
    experience: typeof values.experience === 'string' ? values.experience : '',
    skills: typeof values.skills === 'string' ? values.skills : '',
  }
}

export default function ResumeTab() {
  const [draft, setDraft] = useState(emptyResume)
  const [message, setMessage] = useState('')

  useEffect(() => {
    try {
      setDraft(readResumeDraft())
    } catch {
      setMessage('Не удалось прочитать сохранённый черновик. Его можно заполнить заново.')
    }
  }, [])

  function update<K extends keyof ResumeDraft>(key: K, value: ResumeDraft[K]) {
    setDraft((current) => ({ ...current, [key]: value }))
    setMessage('')
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    try {
      window.localStorage.setItem('jobly-resume-draft', JSON.stringify(draft))
      setMessage('Черновик сохранён в этом браузере.')
    } catch {
      setMessage('Не удалось сохранить черновик. Проверьте доступное место в браузере.')
    }
  }

  return <section className="workspace-content">
    <p className="jobs-eyebrow">ВАША ПРОФЕССИОНАЛЬНАЯ ИСТОРИЯ</p>
    <h1>Моё резюме</h1>
    <p className="workspace-lead">Заполните основные данные — черновик останется в этом браузере.</p>
    <form className="resume-form" onSubmit={save}>
      <label>Имя и фамилия<input value={draft.name} onChange={(event) => update('name', event.target.value)} autoComplete="name" required maxLength={120} placeholder="Александр Иванов"/></label>
      <label>Email<input value={draft.email} onChange={(event) => update('email', event.target.value)} type="email" autoComplete="email" required maxLength={255} placeholder="you@example.com"/></label>
      <label>Желаемая должность<input value={draft.role} onChange={(event) => update('role', event.target.value)} required maxLength={120} placeholder="Например, frontend-разработчик"/></label>
      <label>Опыт и проекты<textarea value={draft.experience} onChange={(event) => update('experience', event.target.value)} rows={5} maxLength={4000} placeholder="Опишите учебные проекты, задачи и результаты"/></label>
      <label>Навыки<textarea value={draft.skills} onChange={(event) => update('skills', event.target.value)} rows={3} maxLength={2000} placeholder="Например: TypeScript, React, Git"/></label>
      <button className="search-button">Сохранить черновик <span>→</span></button>
      {message && <p className="resume-message" role="status">{message}</p>}
    </form>
  </section>
}
