import { FormEvent, useEffect, useState } from 'react'
import AutoGrowTextarea from '../../components/AutoGrowTextarea'

type PracticeTurn = { position: number; question: string; referenceAnswer?: string; userAnswer?: string; score?: number; shortFeedback?: string; detailedAnswer?: string }
type PracticeSession = { id: number; scenario: string; topic: string; status: string; totalScore: number; createdAt: string; turns: PracticeTurn[] }
type PracticeHistory = Omit<PracticeSession, 'turns'> & { questionCount: number }

const steps = [
  'Сформулировать короткий рассказ о себе и своём направлении',
  'Подготовить примеры проектов и своего вклада в них',
  'Записать вопросы о задачах, команде и формате работы',
]

export default function PreparationTab() {
  const [checked, setChecked] = useState<boolean[]>(steps.map(() => false))
  const [scenario, setScenario] = useState('technical')
  const [topic, setTopic] = useState('')
  const [session, setSession] = useState<PracticeSession | null>(null)
  const [history, setHistory] = useState<PracticeHistory[]>([])
  const [answer, setAnswer] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [openDetails, setOpenDetails] = useState<number | null>(null)
  const completed = checked.filter(Boolean).length

  async function loadHistory() {
    try { const response = await fetch('/api/v1/assistant/practice/sessions'); if (response.ok) setHistory(await response.json() as PracticeHistory[]) } catch { /* History stays available for retry. */ }
  }
  useEffect(() => { void loadHistory() }, [])

  async function startPractice(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError('')
    try {
      const response = await fetch('/api/v1/assistant/practice/sessions', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ scenario, topic }) })
      const data = await response.json() as PracticeSession & { error?: string }
      if (!response.ok) throw new Error(data.error || 'Не удалось начать подготовку')
      setSession(data); setTopic(data.topic); setAnswer(''); setOpenDetails(null); void loadHistory()
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Локальная модель не ответила') }
    finally { setBusy(false) }
  }

  async function submitAnswer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!session || !answer.trim()) return
    setBusy(true); setError('')
    try {
      const response = await fetch(`/api/v1/assistant/practice/sessions/${session.id}/answer`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ answer }) })
      const result = await response.json() as { position: number; score: number; shortFeedback: string; detailedAnswer: string; referenceAnswer: string; error?: string }
      if (!response.ok) throw new Error(result.error || 'Не удалось оценить ответ')
      setSession(current => current ? { ...current, totalScore: current.totalScore + result.score, turns: current.turns.map(turn => turn.position === result.position ? { ...turn, userAnswer: answer, score: result.score, shortFeedback: result.shortFeedback, detailedAnswer: result.detailedAnswer, referenceAnswer: result.referenceAnswer } : turn) } : current)
      setAnswer(''); void loadHistory()
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Локальная модель не ответила') }
    finally { setBusy(false) }
  }

  async function nextQuestion() {
    if (!session) return
    setBusy(true); setError('')
    try {
      const response = await fetch(`/api/v1/assistant/practice/sessions/${session.id}/next`, { method: 'POST' })
      const turn = await response.json() as PracticeTurn & { error?: string }
      if (!response.ok) throw new Error(turn.error || 'Не удалось подготовить следующий вопрос')
      setSession(current => current ? { ...current, turns: [...current.turns, turn] } : current)
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Локальная модель не ответила') }
    finally { setBusy(false) }
  }

  async function completeSession() {
    if (!session) return
    setBusy(true); setError('')
    try { const response = await fetch(`/api/v1/assistant/practice/sessions/${session.id}/complete`, { method: 'POST' }); const data = await response.json() as { status?: string; error?: string }; if (!response.ok) throw new Error(data.error || 'Не удалось завершить прохождение'); setSession(current => current ? { ...current, status: 'completed' } : current); void loadHistory() }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'Не удалось завершить прохождение') }
    finally { setBusy(false) }
  }

  async function openHistory(id: number) {
    setBusy(true); setError('')
    try { const response = await fetch(`/api/v1/assistant/practice/sessions/${id}`); const data = await response.json() as PracticeSession & { error?: string }; if (!response.ok) throw new Error(data.error || 'Не удалось открыть историю'); setSession(data); setTopic(data.topic); setAnswer(''); setOpenDetails(null) }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'Не удалось открыть историю') }
    finally { setBusy(false) }
  }

  return <section className="workspace-content">
    <p className="jobs-eyebrow">МАЛЕНЬКИЕ ШАГИ К УВЕРЕННОСТИ</p>
    <h1>Подготовка</h1>
    <p className="workspace-lead">Соберите основу для отклика и спокойно подготовьтесь к собеседованию.</p>
    <div className="preparation-grid">
      <section className="preparation-card">
        <div className="preparation-card-heading"><h2>План подготовки</h2><span>{completed} из {steps.length}</span></div>
        {steps.map((step, index) => <label className="preparation-step" key={step}>
          <input
            type="checkbox"
            checked={checked[index]}
            onChange={(event) => setChecked((items) => items.map((item, itemIndex) => itemIndex === index ? event.target.checked : item))}
          />
          <span>{step}</span>
        </label>)}
      </section>
      <section className="preparation-card">
        <h2>Продолжить подготовку</h2>
        <p>Пройдите короткую практику и освежите полезные рекомендации.</p>
        <div className="preparation-links">
          <a href="/tests">Пройти тестирование <span>→</span></a>
          <a href="/knowledge">Открыть базу знаний <span>→</span></a>
        </div>
      </section>
    </div>

    <section className="practice-dialog service-card">
      <div className="practice-dialog-heading"><div><p className="jobs-eyebrow">ТРЕНАЖЁР С ЛОКАЛЬНОЙ МОДЕЛЬЮ</p><h2>Подготовка в формате диалога</h2><p>Модель задаёт вопрос и оценивает ответ по смыслу от 0 до 10 с точностью до десятых. За верную формулировку своими словами баллы не снимаются; краткий эталон и подробный разбор можно открыть после ответа.</p></div>{session && <div className="practice-head-actions">{session.status === 'active' && <button className="practice-new" type="button" disabled={busy} onClick={() => void completeSession()}>Завершить</button>}<button className="practice-new" type="button" onClick={() => { setSession(null); setError('') }}>Новое прохождение</button></div>}</div>
      {!session ? <form className="practice-start" onSubmit={startPractice}>
        <label>Сценарий<select value={scenario} onChange={event => setScenario(event.target.value)}><option value="technical">Технический вопрос</option><option value="interview">Собеседование</option><option value="general">Поиск работы и коммуникация</option></select></label>
        <label>Тема или роль<input value={topic} onChange={event => setTopic(event.target.value)} maxLength={240} required placeholder="Например: React, стажировка аналитика, Junior Python"/></label>
        <button className="service-primary" disabled={busy || !topic.trim()}>{busy ? 'Готовим первый вопрос…' : 'Начать подготовку'} <span>→</span></button>
        {busy && <p className="practice-wait">Локальная модель составляет вопрос. Обычно это занимает 10–15 секунд.</p>}
      </form> : <>
        <div className="practice-session-meta"><span>{session.topic}</span><strong>Средняя оценка {session.totalScore.toFixed(1)} / 10</strong></div>
        <div className="practice-conversation" aria-live="polite">{session.turns.map(turn => <article className="practice-turn" key={turn.position}>
          <div className="practice-question-bubble"><small>ВОПРОС {turn.position}</small><p>{turn.question}</p></div>
          {turn.userAnswer && <><div className="practice-answer-bubble"><small>ВАШ ОТВЕТ</small><p>{turn.userAnswer}</p></div><div className="practice-evaluation"><div className="practice-score"><strong>{turn.score?.toFixed(1)}</strong><span>/ 10</span></div><p>{turn.shortFeedback}</p><button type="button" className="practice-details-toggle" onClick={() => setOpenDetails(openDetails === turn.position ? null : turn.position)}>{openDetails === turn.position ? 'Скрыть подробный разбор' : 'Показать эталон и подробный ответ'}</button>{openDetails === turn.position && <div className="practice-detailed"><strong>Краткий эталонный ответ</strong><p>{turn.referenceAnswer}</p><strong>Подробный разбор</strong><p>{turn.detailedAnswer}</p></div>}</div></>}
        </article>)}</div>
        {session.status === 'completed' ? <p className="practice-wait">Прохождение завершено. Оно сохранено в вашей истории.</p> : session.turns.at(-1)?.userAnswer ? <button className="service-primary practice-next" type="button" disabled={busy} onClick={() => void nextQuestion()}>{busy ? 'Модель готовит следующий вопрос…' : 'Следующий вопрос'} <span>→</span></button> : <form className="practice-answer-form" onSubmit={submitAnswer}><label htmlFor="practice-answer">Ваш ответ</label><AutoGrowTextarea id="practice-answer" value={answer} onChange={event => setAnswer(event.target.value)} rows={3} maxLength={4000} placeholder="Ответьте своими словами — дословно повторять эталон не нужно." disabled={busy}/><button className="service-primary" disabled={busy || !answer.trim()}>{busy ? 'Модель разбирает ответ…' : 'Отправить ответ'} <span>→</span></button></form>}
        {busy && <p className="practice-wait">Модель работает локально; обычно ожидание занимает 10–15 секунд.</p>}
      </>}
      {error && <p className="practice-error" role="alert">{error}</p>}
    </section>

    <section className="practice-history"><div><p className="jobs-eyebrow">ВАШ ПРОГРЕСС</p><h2>История прохождений</h2></div>{history.length ? history.map(item => <button type="button" className="practice-history-item" key={item.id} disabled={busy} onClick={() => void openHistory(item.id)}><span><strong>{item.topic}</strong><small>{new Date(item.createdAt).toLocaleString('ru-RU')} · {item.questionCount} вопросов · {item.status === 'active' ? 'продолжается' : 'завершено'}</small></span><b>{item.totalScore.toFixed(1)} / 10</b></button>) : <p>Здесь появятся ваши прохождения. Вопросы и ответы сохраняются только в истории этого аккаунта.</p>}</section>
  </section>
}
