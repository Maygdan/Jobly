import { FormEvent, useState } from 'react'

export default function FeedbackPage({ path }: { path: '/problem' | '/support' }) {
  const isProblem = path === '/problem'
  const [reportSaved, setReportSaved] = useState(false)
  const [error, setError] = useState('')

  function saveDraft(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const values = Object.fromEntries(new FormData(event.currentTarget).entries())
    const key = isProblem ? 'jobly-problem-draft' : 'jobly-support-draft'
    try {
      localStorage.setItem(key, JSON.stringify({ ...values, savedAt: new Date().toISOString() }))
      setReportSaved(true)
      setError('')
    } catch {
      setReportSaved(false)
      setError('Не удалось сохранить черновик в этом браузере.')
    }
  }

  return <>
    <p className="jobs-eyebrow">{isProblem ? 'ПОМОГИТЕ СТАТЬ ЛУЧШЕ' : 'МЫ НА СВЯЗИ'}</p>
    <h1>{isProblem ? 'Нашли проблему?' : 'Поддержка'}</h1>
    <p className="service-lead">
      {isProblem ? 'Расскажите, что пошло не так, и мы разберёмся.' : 'Опишите свой вопрос — подготовим обращение.'}
    </p>
    <form className="service-card feedback-form" onSubmit={saveDraft}>
      <label>Тема<input name="subject" required placeholder={isProblem ? 'Например, не открывается вакансия' : 'Коротко о вопросе'}/></label>
      <label>
        {isProblem ? 'Что произошло?' : 'Ваше сообщение'}
        <textarea
          name="message"
          rows={6}
          required
          placeholder={isProblem ? 'Шаги, которые привели к проблеме, и что вы ожидали увидеть' : 'Опишите, чем мы можем помочь'}
        />
      </label>
      <label>Email для ответа <span className="optional-label">(необязательно)</span>
        <input name="email" type="email" placeholder="you@example.com"/>
      </label>
      <button className="service-primary">Сохранить обращение <span>→</span></button>
      {error && <p className="auth-error" role="alert">{error}</p>}
      {reportSaved && <p className="draft-notice" role="status">Черновик сохранён в этом браузере. Отправка обращений пока не подключена.</p>}
    </form>
  </>
}
