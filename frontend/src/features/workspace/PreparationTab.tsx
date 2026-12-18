import { FormEvent, useEffect, useState } from 'react'
import AutoGrowTextarea from '../../components/AutoGrowTextarea'

type PracticeTurn = { position: number; question: string; referenceAnswer?: string; userAnswer?: string; score?: number; shortFeedback?: string; detailedAnswer?: string }
type PracticeSession = { id: number; scenario: string; topic: string; status: string; totalScore: number; createdAt: string; turns: PracticeTurn[] }
type PracticeHistory = Omit<PracticeSession, 'turns'> & { questionCount: number }
type CodewarsChallenge = { slug: string; name: string; description?: string; url: string; category: string; tags: string[]; languages: string[]; rank: { name: string } }
type RunnerResult = { stdout?: string | null; stderr?: string | null; compile_output?: string | null; time?: string | null; memory?: number | null; status?: { id: number; description: string } }
const runnerLanguages = ['python', 'javascript', 'typescript', 'go', 'java', 'c', 'cpp', 'ruby', 'php']
const taskBriefs: Record<string, { brief: string; stdin: string; expected: string }> = {
  'opposite-number': { brief: 'Задача Jobly по теме: прочитайте целое число и выведите число с противоположным знаком.', stdin: '8', expected: '-8' },
  'return-negative': { brief: 'Задача Jobly по теме: для введённого целого числа выведите его отрицательное значение; ноль остаётся нулём.', stdin: '5', expected: '-5' },
  'sum-of-two-lowest-positive-integers': { brief: 'Задача Jobly по теме: во входной строке даны целые числа через пробел. Выведите сумму двух наименьших.', stdin: '19 5 42 2 77', expected: '7' },
  'valid-braces': { brief: 'Задача Jobly по теме: проверьте, правильно ли вложены скобки (), [] и {}. Выведите true или false.', stdin: '([]{})', expected: 'true' },
  'duplicate-encoder': { brief: 'Задача Jobly по теме: для каждого символа строки выведите «(», если он встречается один раз без учёта регистра, иначе «)».', stdin: 'Success', expected: ')())())' },
  'find-the-odd-int': { brief: 'Задача Jobly по теме: в строке целых чисел ровно одно число встречается нечётное число раз. Выведите его.', stdin: '7 3 3 7 7', expected: '7' },
  'array-diff': { brief: 'Задача Jobly по теме: первая строка — элементы A, вторая — элементы B. Выведите элементы A, которых нет в B, сохранив порядок.', stdin: '1 2 2 3\n2', expected: '1 3' },
}
const starterCode: Record<string, string> = {
  python: 'import sys\ndata = sys.stdin.read().splitlines()\n\n# Напишите решение и выведите результат\n',
  javascript: "const fs = require('fs');\nconst input = fs.readFileSync(0, 'utf8').trim();\n\n// Напишите решение и выведите результат\n",
  typescript: "const fs = require('fs');\nconst input: string = fs.readFileSync(0, 'utf8').trim();\n\n// Напишите решение и выведите результат\n",
  go: 'package main\n\nimport "fmt"\n\nfunc main() {\n    // Прочитайте входные данные и выведите результат\n    fmt.Println()\n}\n',
  java: 'import java.util.*;\npublic class Main {\n  public static void main(String[] args) {\n    Scanner in = new Scanner(System.in);\n    // Прочитайте входные данные и выведите результат\n  }\n}\n',
  c: '#include <stdio.h>\nint main(void) {\n    // Прочитайте входные данные и выведите результат\n    return 0;\n}\n',
  cpp: '#include <iostream>\nusing namespace std;\nint main() {\n    // Прочитайте входные данные и выведите результат\n    return 0;\n}\n',
  ruby: '# Прочитайте входные данные и выведите результат\ninput = STDIN.read\n',
  php: "<?php\n$input = stream_get_contents(STDIN);\n// Прочитайте входные данные и выведите результат\n",
}

export default function PreparationTab({ embedded = false }: { embedded?: boolean }) {
  const [scenario, setScenario] = useState('technical')
  const [topic, setTopic] = useState('')
  const [session, setSession] = useState<PracticeSession | null>(null)
  const [history, setHistory] = useState<PracticeHistory[]>([])
  const [answer, setAnswer] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [openDetails, setOpenDetails] = useState<number | null>(null)
  const [codewars, setCodewars] = useState<CodewarsChallenge[]>([])
  const [codewarsLoading, setCodewarsLoading] = useState(true)
  const [codewarsError, setCodewarsError] = useState('')
  const [codewarsQuery, setCodewarsQuery] = useState('')
  const [codewarsLanguage, setCodewarsLanguage] = useState('')
  const [selectedCodeTask, setSelectedCodeTask] = useState<CodewarsChallenge | null>(null)

  async function loadHistory() {
    try { const response = await fetch('/api/v1/assistant/practice/sessions'); if (response.ok) setHistory(await response.json() as PracticeHistory[]) } catch { /* History stays available for retry. */ }
  }
  useEffect(() => { void loadHistory() }, [])
  useEffect(() => {
    let active = true
    fetch('/api/v1/preparation/codewars').then(async response => {
      const data = await response.json() as CodewarsChallenge[] | { error?: string }
      if (!response.ok) throw new Error(!Array.isArray(data) && data.error ? data.error : 'Не удалось загрузить задачи')
      if (active) setCodewars(data as CodewarsChallenge[])
    }).catch(reason => { if (active) setCodewarsError(reason instanceof Error ? reason.message : 'Codewars сейчас недоступен') })
      .finally(() => { if (active) setCodewarsLoading(false) })
    return () => { active = false }
  }, [])
  const codewarsLanguages = [...new Set(codewars.flatMap(item => item.languages))].sort((a, b) => a.localeCompare(b))
  const visibleCodewars = codewars.filter(item => {
    const query = codewarsQuery.trim().toLocaleLowerCase()
    const text = `${item.name} ${item.category} ${item.tags.join(' ')}`.toLocaleLowerCase()
    return (!query || text.includes(query)) && (!codewarsLanguage || item.languages.some(language => language.toLocaleLowerCase() === codewarsLanguage.toLocaleLowerCase()))
  })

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

  return <section className={`workspace-content${embedded ? ' preparation-embedded' : ''}`}>
    {!embedded && <><p className="jobs-eyebrow">МАЛЕНЬКИЕ ШАГИ К УВЕРЕННОСТИ</p><h1>Подготовка</h1><p className="workspace-lead">Соберите основу для отклика и спокойно подготовьтесь к собеседованию.</p></>}
    <section className="codewars-library service-card">
      <div className="practice-dialog-heading"><div><p className="jobs-eyebrow">ВНЕШНИЙ ТРЕНАЖЁР</p><h2>Задачи Codewars</h2><p>Выберите тему или язык, откройте задачу на Codewars и решите её в оригинальном тренажёре. Jobly показывает данные из публичного API; проверка и текст задания остаются на Codewars.</p></div><a className="codewars-source-link" href="https://www.codewars.com/kata/" target="_blank" rel="noreferrer">Все задачи <span>↗</span></a></div>
      <div className="codewars-filters"><label>Тема<input value={codewarsQuery} onChange={event => setCodewarsQuery(event.target.value)} placeholder="Например, arrays, algorithms"/></label><label>Язык<select value={codewarsLanguage} onChange={event => setCodewarsLanguage(event.target.value)}><option value="">Все языки</option>{codewarsLanguages.map(language => <option key={language} value={language}>{language}</option>)}</select></label></div>
      {codewarsLoading ? <p className="codewars-status">Загружаем подборку Codewars…</p> : codewarsError ? <p className="codewars-status" role="status">{codewarsError}</p> : selectedCodeTask ? <CodewarsRunner key={selectedCodeTask.slug} task={selectedCodeTask} onBack={() => setSelectedCodeTask(null)} /> : visibleCodewars.length ? <div className="codewars-grid">{visibleCodewars.map(item => <article className="codewars-card" key={item.slug}><div className="codewars-card-meta"><span>{item.rank?.name || 'Уровень не указан'}</span><span>{item.category}</span></div><h3>{item.name}</h3><div className="codewars-tags">{item.tags.slice(0, 4).map(tag => <span key={tag}>{tag}</span>)}</div><p className="codewars-languages">{item.languages.slice(0, 6).join(' · ') || 'Языки не указаны'}</p><div className="codewars-card-actions">{taskBriefs[item.slug] ? <button type="button" onClick={() => setSelectedCodeTask(item)}>Решить в Jobly <span>→</span></button> : <a href={item.url} target="_blank" rel="noreferrer">Решить на Codewars <span>↗</span></a>}<a href={item.url} target="_blank" rel="noreferrer">Условие ↗</a></div></article>)}</div> : <p className="codewars-status">По этому запросу задач в подборке не найдено.</p>}
      <small className="codewars-attribution">Задания принадлежат Codewars и их авторам. Jobly получает только метаданные конкретных задач через документированный API и ведёт пользователя на оригинальную страницу.</small>
    </section>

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

function CodewarsRunner({ task, onBack }: { task: CodewarsChallenge; onBack: () => void }) {
  const [language, setLanguage] = useState('python')
  const [source, setSource] = useState(starterCode.python)
  const [stdin, setStdin] = useState(taskBriefs[task.slug].stdin)
  const [result, setResult] = useState<RunnerResult | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const expected = taskBriefs[task.slug].expected
  const actual = result?.stdout?.replace(/\r\n/g, '\n').trimEnd() ?? ''
  const correct = Boolean(result && result.status?.id === 3 && actual.trim() === expected.trim())

  async function run(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(''); setResult(null)
    try {
      const response = await fetch('/api/v1/preparation/codewars/execute', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ language, source, stdin }) })
      const data = await response.json() as RunnerResult & { error?: string }
      if (!response.ok) throw new Error(data.error || 'Не удалось запустить код')
      setResult(data)
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Сервис запуска кода недоступен') }
    finally { setBusy(false) }
  }

  return <div className="codewars-workspace" id="jobly-code-editor"><div className="codewars-workspace-heading"><div><p className="jobs-eyebrow">РЕШЕНИЕ В JOBLY</p><h3>{task.name}</h3></div><button type="button" className="practice-new" onClick={onBack}>← К списку задач</button></div><p className="codewars-brief">{taskBriefs[task.slug].brief}</p>{task.description && <details className="codewars-full-description"><summary>Полное условие Codewars</summary><pre>{task.description}</pre><a href={task.url} target="_blank" rel="noreferrer">Открыть оригинал задачи ↗</a></details>}<div className="codewars-example"><span>Пример ввода</span><code>{taskBriefs[task.slug].stdin}</code><span>Ожидаемый вывод</span><code>{taskBriefs[task.slug].expected}</code></div><form className="codewars-run-form" onSubmit={run}><label>Язык<select value={language} onChange={event => { const next = event.target.value; setLanguage(next); setSource(starterCode[next]); setResult(null) }}>{runnerLanguages.map(item => <option key={item} value={item}>{item}</option>)}</select></label><label>Ваш код<textarea className="codewars-source" value={source} onChange={event => setSource(event.target.value)} spellCheck={false} required /></label><label>Входные данные<textarea className="codewars-stdin" value={stdin} onChange={event => setStdin(event.target.value)} spellCheck={false} /></label><button className="service-primary" disabled={busy || !source.trim()}>{busy ? 'Выполняем…' : 'Запустить код'} <span>▶</span></button></form>{error && <p className="practice-error" role="alert">{error}</p>}{result && <div className="codewars-output" aria-live="polite"><div><strong>{result.status?.id === 3 ? (correct ? 'Пример пройден' : 'Пример не пройден') : 'Результат выполнения'}</strong><span>{result.status?.description || 'Статус неизвестен'}{result.time ? ` · ${result.time} с` : ''}{result.memory ? ` · ${result.memory} КБ` : ''}</span></div>{result.stdout && <pre>{result.stdout}</pre>}{result.compile_output && <pre className="is-error">{result.compile_output}</pre>}{result.stderr && <pre className="is-error">{result.stderr}</pre>}{!result.stdout && !result.compile_output && !result.stderr && <pre>(программа ничего не вывела)</pre>}{result.status?.id === 3 && !correct && <p>Ожидаемый вывод: <code>{expected}</code></p>}<p>Сравнение выполняется только с одним открытым учебным примером Jobly; это не результат скрытых тестов Codewars.</p></div>}<p className="codewars-privacy-note">Код отправляется на внешний сервис Judge0 CE для выполнения. Не вставляйте секреты и личные данные. Jobly не запускает скрытые тесты Codewars.</p></div>
}
