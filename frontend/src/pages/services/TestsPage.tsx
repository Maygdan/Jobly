import { useCallback, useEffect, useRef, useState } from 'react'

type Question = { id: number; title: string; body: string; track: string; level: number; options: string[]; seconds: number }
type Attempt = { attemptId: number; mode: 'standard' | 'blitz'; track: string; status: 'active' | 'paused' | 'completed'; index: number; total: number; score: number; question?: Question }
type History = { id: number; mode: string; track: string; role: string; level: number; score: number; status: string; startedAt: string }
const levels = ['Начинающий', 'Базовый', 'Уверенный', 'Продвинутый', 'Эксперт']

export default function TestsPage({ embedded = false }: { embedded?: boolean }) {
  const [track, setTrack] = useState('technical')
  const [role, setRole] = useState('backend-go')
  const [level, setLevel] = useState(1)
  const [attempt, setAttempt] = useState<Attempt | null>(null)
  const [history, setHistory] = useState<History[]>([])
  const [combined, setCombined] = useState(true)
  const [selected, setSelected] = useState<number | null>(null)
  const [feedback, setFeedback] = useState<{ correct: boolean; correctIndex: number; explanation: string; points: number } | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [secondsLeft, setSecondsLeft] = useState(0)
  const attemptRef = useRef<Attempt | null>(null)
  const hiddenAt = useRef(false)

  useEffect(() => { attemptRef.current = attempt }, [attempt])
  const loadHistory = useCallback(async () => {
    try { const response = await fetch('/api/v1/simulation/attempts'); if (response.ok) { const items = await response.json() as History[]; setHistory(items); return items } } catch { /* History is supplementary to the active simulation. */ }
    return [] as History[]
  }, [])

  const loadAttempt = useCallback(async (id: number) => {
    const response = await fetch(`/api/v1/simulation/attempts/${id}`)
    const data = await response.json() as Attempt & { error?: string }
    if (!response.ok) throw new Error(data.error || 'Не удалось загрузить симуляцию')
    setAttempt(data); setSelected(null); setFeedback(null); setSecondsLeft(data.question?.seconds ?? 0)
  }, [])

  useEffect(() => {
    let active = true
    void loadHistory().then((items) => {
      const current = items.find((item) => item.status === 'active' || item.status === 'paused')
      if (active && current) void loadAttempt(current.id).catch((reason: Error) => setError(reason.message))
    })
    return () => { active = false }
  }, [loadHistory, loadAttempt])

  async function start(mode: 'standard' | 'blitz', fullSequence = false) {
    setCombined(fullSequence)
    setBusy(true); setError(''); setSelected(null); setFeedback(null)
    try {
      const response = await fetch('/api/v1/simulation/attempts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mode, track, role, level }) })
      const data = await response.json() as Attempt & { error?: string }
      if (!response.ok) throw new Error(data.error || 'Не удалось начать симуляцию')
      setAttempt(data); setSecondsLeft(data.question?.seconds ?? 0)
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Ошибка соединения') }
    finally { setBusy(false) }
  }

  async function pause(resume = false) {
    if (!attempt) return
    setBusy(true); setError('')
    try {
      const response = await fetch(`/api/v1/simulation/attempts/${attempt.attemptId}/${resume ? 'resume' : 'pause'}`, { method: 'POST' })
      const data = await response.json() as { status?: Attempt['status']; error?: string }
      if (!response.ok) throw new Error(data.error || 'Не удалось обновить симуляцию')
      if (data.status === 'active') await loadAttempt(attempt.attemptId)
      else { setAttempt({ ...attempt, status: data.status || 'paused' }); setSelected(null) }
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Ошибка соединения') }
    finally { setBusy(false) }
  }

  const interrupt = useCallback(async () => {
    const current = attemptRef.current
    if (!current || current.status !== 'active') return
    try {
      const response = await fetch(`/api/v1/simulation/attempts/${current.attemptId}/interrupt`, { method: 'POST', keepalive: true })
      const result = await response.json() as { status: Attempt['status'] }
      setAttempt((value) => value?.attemptId === current.attemptId ? { ...value, status: result.status } : value)
      setSelected(null)
      if (result.status === 'active') await loadAttempt(current.attemptId)
      void loadHistory()
    } catch { /* The server timer remains authoritative when the client disappears. */ }
  }, [loadAttempt, loadHistory])

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') { hiddenAt.current = true; void interrupt() }
      else if (hiddenAt.current) { hiddenAt.current = false; const current = attemptRef.current; if (current?.status === 'active') void loadAttempt(current.attemptId) }
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [interrupt, loadAttempt])

  useEffect(() => {
    if (!attempt || attempt.status !== 'active' || secondsLeft <= 0) return
    const timer = window.setTimeout(() => setSecondsLeft((value) => Math.max(0, value - 1)), 1000)
    return () => window.clearTimeout(timer)
  }, [attempt, secondsLeft])

  useEffect(() => {
    if (attempt?.status === 'active' && secondsLeft === 0 && attempt.question) void submitAnswer(-1)
    // The server validates both blitz and standard deadlines.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [secondsLeft, attempt?.attemptId, attempt?.index])

  async function submitAnswer(choice: number) {
    if (!attempt || !attempt.question || busy || selected !== null) return
    setBusy(true); setSelected(choice)
    try {
      const response = await fetch(`/api/v1/simulation/attempts/${attempt.attemptId}/answer`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ selectedIndex: choice }) })
      const result = await response.json() as { correct: boolean; correctIndex: number; timedOut: boolean; points: number; explanation: string; status: Attempt['status']; error?: string }
      if (!response.ok) throw new Error(result.error || 'Не удалось сохранить ответ')
      if (attempt.mode === 'standard') setFeedback({ correct: result.correct, correctIndex: result.correctIndex, explanation: result.explanation, points: result.points })
      else if (result.status === 'completed') { await loadAttempt(attempt.attemptId); void loadHistory() }
      else { await loadAttempt(attempt.attemptId); setSelected(null) }
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Ошибка соединения'); setSelected(null) }
    finally { setBusy(false) }
  }

  async function nextStandardQuestion() {
    if (!attempt) return
    setFeedback(null); setSelected(null); await loadAttempt(attempt.attemptId); void loadHistory()
  }

  return <>
    {!embedded && <><p className="jobs-eyebrow">ТРЕНАЖЁР СОБЕСЕДОВАНИЙ</p><h1>Симуляция</h1><p className="service-lead">Пройдите обычный раунд, блиц-цепочку или обе части подряд. Результаты сохраняются в вашем аккаунте.</p></>}

    {!attempt && <>
      <section className="service-card simulation-setup">
        <div><h2>Настройте раунд</h2><p>Выберите направление, роль и сложность заданий.</p></div>
        <div className="simulation-controls"><label>Направление<select value={track} onChange={(event) => setTrack(event.target.value)}><option value="technical">Техническая часть</option><option value="general">Обычная часть</option></select></label><label>Роль и язык<select value={role} onChange={(event) => setRole(event.target.value)}><optgroup label="Backend"><option value="backend-go">Backend · Go</option><option value="backend-java">Backend · Java</option><option value="backend-javascript">Backend · JavaScript</option></optgroup><optgroup label="Frontend"><option value="frontend-react">Frontend · React</option></optgroup><option value="all">Любая IT-позиция</option></select></label><label>Уровень<select value={level} onChange={(event) => setLevel(Number(event.target.value))}>{levels.map((item, index) => <option key={item} value={index + 1}>{item}</option>)}</select></label></div>
        <div className="simulation-mode-grid"><article className="simulation-full-mode"><span className="simulation-mode-icon">✳</span><h3>Полная симуляция</h3><p>Сначала обычный раунд, затем блиц по выбранному направлению.</p><button className="service-primary" disabled={busy} onClick={() => void start('standard', true)}>Начать симуляцию</button></article><article><span className="simulation-mode-icon">◷</span><h3>Обычный раунд</h3><p>Задания выбранной сложности и краткий разбор ответа.</p><button className="secondary-simulation-button" disabled={busy} onClick={() => void start('standard')}>Начать раунд</button></article><article><span className="simulation-mode-icon">⚡</span><h3>Блиц</h3><p>Цепочка вопросов по 30 секунд. Скорость приносит баллы, неверный ответ завершает блиц.</p><button className="secondary-simulation-button" disabled={busy} onClick={() => void start('blitz')}>Начать блиц</button></article></div>
        {error && <p className="auth-error" role="alert">{error}</p>}
      </section>
      <section className="simulation-levels"><h2>Пять уровней сложности</h2><div>{levels.map((item, index) => <article className={index + 1 === level ? 'active' : ''} key={item}><span>0{index + 1}</span><strong>{item}</strong><small>{(index + 1) * 5} минут · больше вопросов</small></article>)}</div></section>
      <section className="simulation-history"><h2>Последние попытки</h2>{history.length ? history.slice(0, 5).map((item, index) => <article key={`${item.startedAt}-${index}`}><span>{item.mode === 'blitz' ? 'Блиц' : 'Обычный раунд'} · {item.track === 'technical' ? 'Техническая часть' : 'Обычная часть'}</span><strong>{item.score} баллов</strong><small>{new Date(item.startedAt).toLocaleDateString('ru-RU')}</small></article>) : <p>Пока нет завершённых попыток.</p>}</section>
    </>}

    {attempt && <section className="service-card simulation-stage">
      <progress className="round-progress" aria-label="Завершено вопросов" value={attempt.status === 'completed' ? attempt.total : attempt.index} max={Math.max(1, attempt.total)}/>
      <div className="simulation-stage-head"><div><span className="article-category">{attempt.mode === 'blitz' ? 'Блиц' : 'Обычный раунд'}</span><h2>{attempt.track === 'technical' ? 'Техническая часть' : 'Обычная часть'}</h2><p>Вопрос {Math.min(attempt.index + (attempt.status === 'completed' ? 0 : 1), attempt.total)} из {attempt.total} · {levels[attempt.question?.level ? attempt.question.level - 1 : level - 1]}</p></div><div className="simulation-score">{attempt.score}<small>баллов</small></div></div>
      {attempt.status === 'completed' ? <div className="simulation-result"><span>✦</span><h3>Раунд завершён</h3><p>Ваш результат: <strong>{attempt.score} баллов</strong>.</p><div className="simulation-result-actions">{attempt.mode === 'standard' && combined && <button className="service-primary" onClick={() => { setAttempt(null); setSelected(null); setFeedback(null); void start('blitz', true) }}>Перейти к блицу</button>}<button className="secondary-simulation-button" onClick={() => { setAttempt(null); setSelected(null); setFeedback(null); void loadHistory() }}>К выбору раунда</button></div></div>
      : attempt.question && <><div className="simulation-stage-content" aria-hidden={attempt.status === 'paused'}><div className="simulation-question-meta"><strong className={secondsLeft <= 10 ? 'urgent' : ''}>{attempt.mode === 'blitz' ? `00:${String(secondsLeft).padStart(2, '0')}` : `${String(Math.floor(secondsLeft / 60)).padStart(2, '0')}:${String(secondsLeft % 60).padStart(2, '0')}`}</strong>{attempt.status === 'active' && <button disabled={busy} onClick={() => void pause()}>Ⅱ Пауза</button>}</div><h3 className="simulation-question">{attempt.question.title}</h3><p className="simulation-question-body">{attempt.question.body}</p><div className="quiz-answers">{attempt.question.options.map((option, index) => { const answerClass = feedback ? (index === feedback.correctIndex ? 'correct' : selected === index ? 'incorrect' : '') : selected === index ? 'selected-answer' : ''; return <button key={`${attempt.question?.id}-${index}`} className={answerClass} disabled={busy || selected !== null || attempt.status !== 'active'} onClick={() => void submitAnswer(index)}>{option}</button> })}</div>{feedback && <div className={`simulation-feedback ${feedback.correct ? 'positive' : 'negative'}`}><strong>{feedback.correct ? `Верно · +${feedback.points} баллов` : 'Пока неверно · 0 баллов'}</strong><p>{feedback.explanation}</p><button className="service-primary" onClick={() => void nextStandardQuestion()}>Следующий вопрос</button></div>}</div>{attempt.status === 'paused' && <div className="simulation-pause-overlay"><div className="simulation-paused"><span className="simulation-mode-icon">Ⅱ</span><h3>Раунд на паузе</h3><p>Время остановлено. После продолжения таймер начнётся заново.</p><button className="service-primary" disabled={busy} onClick={() => void pause(true)}>Продолжить</button><button className="secondary-simulation-button" disabled={busy} onClick={() => { setAttempt(null); setSelected(null); setFeedback(null); setError(''); void loadHistory() }}>Вернуться в меню</button></div></div>}</>}
      {error && <p className="auth-error" role="alert">{error}</p>}
    </section>}
  </>
}
