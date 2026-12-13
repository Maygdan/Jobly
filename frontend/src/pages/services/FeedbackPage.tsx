import { FormEvent, useState } from 'react'
import AutoGrowTextarea from '../../components/AutoGrowTextarea'

export default function FeedbackPage({ path: _path }: { path: '/problem' | '/support' }) {
  const [reportSaved, setReportSaved] = useState(false)
  const [error, setError] = useState('')

  function saveDraft(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const values = Object.fromEntries(new FormData(event.currentTarget).entries())
    const key = 'jobly-feedback-draft'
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
    <p className="jobs-eyebrow">МЫ НА СВЯЗИ</p>
    <h1>Обратная связь</h1>
    <p className="service-lead">Сообщите об ошибке, задайте вопрос или предложите улучшение — всё попадёт в одно обращение.</p>
    <form className="service-card feedback-form" onSubmit={saveDraft}>
      <label>Тип обращения<select name="category" defaultValue="question"><option value="question">Вопрос</option><option value="problem">Сообщить об ошибке</option><option value="idea">Предложение</option></select></label>
      <label>Тема<input name="subject" required placeholder="Например, не открывается вакансия"/></label>
      <label>
        Ваше сообщение
        <AutoGrowTextarea
          name="message"
          rows={6}
          required
          placeholder="Опишите вопрос, проблему или идею"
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
