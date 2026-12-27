import { FormEvent, useEffect, useRef, useState } from 'react'
import AutoGrowTextarea from '../../components/AutoGrowTextarea'

type PracticeTurn = { position: number; question: string; referenceAnswer?: string; userAnswer?: string; score?: number; shortFeedback?: string; detailedAnswer?: string }
type PracticeSession = { id: number; scenario: string; topic: string; status: string; totalScore: number; createdAt: string; turns: PracticeTurn[] }
type PracticeHistory = Omit<PracticeSession, 'turns'> & { questionCount: number }
type CodewarsChallenge = { slug: string; name: string; description?: string; url: string; category: string; tags: string[]; languages: string[]; rank: { name: string } }
type CodewarsHistory = { id: number; slug: string; taskName: string; language: string; result: string; createdAt: string }
type CodewarsHelpTurn = { role: 'user' | 'assistant'; content: string }
type RunnerResult = { stdout?: string | null; stderr?: string | null; compile_output?: string | null; time?: string | null; memory?: number | null; status?: { id: number; description: string } }
const runnerLanguages = ['python', 'javascript', 'typescript', 'go', 'java', 'c', 'cpp', 'ruby', 'php']
const codewarsTagLabels: Record<string, string> = {
  algorithms: 'Алгоритмы', arrays: 'Массивы', strings: 'Строки',
  'regular expressions': 'Регулярные выражения', fundamentals: 'Основы программирования',
  mathematics: 'Математика', 'data structures': 'Структуры данных', sorting: 'Сортировка',
  lists: 'Списки', 'number theory': 'Теория чисел', 'date time': 'Дата и время',
  reference: 'Практические задачи', logic: 'Логика', puzzles: 'Задачи на логику',
  debugging: 'Поиск ошибок', 'functional programming': 'Функциональное программирование',
  'object-oriented programming': 'ООП', 'higher-order functions': 'Функции высшего порядка',
  'basic language features': 'Основы языка', 'control flow': 'Управление программой',
  'number manipulation': 'Работа с числами', 'sorting and searching': 'Сортировка и поиск',
  'data types': 'Типы данных', recursion: 'Рекурсия', loops: 'Циклы', conditionals: 'Условия',
}
const codewarsCategoryLabels: Record<string, string> = { algorithms: 'Алгоритмы', reference: 'Практические задачи' }
function codewarsDifficulty(rankName: string | undefined) {
  const rank = Number(rankName?.match(/\d+/)?.[0])
  if (!Number.isFinite(rank) || !rank) return 'Сложность не указана'
  if (rank >= 8) return 'Начальный уровень'
  if (rank === 7) return 'Базовый уровень'
  if (rank === 6) return 'Средний уровень'
  if (rank === 5) return 'Продвинутый уровень'
  return 'Экспертный уровень'
}
function codewarsTagLabel(tag: string) {
  return codewarsTagLabels[tag.toLocaleLowerCase()] ?? tag
}
const taskBriefs: Record<string, { brief: string; stdin: string; expected: string }> = {
  'opposite-number': { brief: 'прочитайте целое число и выведите число с противоположным знаком.', stdin: '8', expected: '-8' },
  'return-negative': { brief: 'для введённого целого числа выведите его отрицательное значение; ноль остаётся нулём.', stdin: '5', expected: '-5' },
  'sum-of-two-lowest-positive-integers': { brief: 'во входной строке даны целые числа через пробел. Выведите сумму двух наименьших.', stdin: '19 5 42 2 77', expected: '7' },
  'valid-braces': { brief: 'проверьте, правильно ли вложены скобки (), [] и {}. Выведите true или false.', stdin: '([]{})', expected: 'true' },
  'duplicate-encoder': { brief: 'для каждого символа строки выведите «(», если он встречается один раз без учёта регистра, иначе «)».', stdin: 'Success', expected: ')())())' },
  'find-the-odd-int': { brief: 'в строке целых чисел ровно одно число встречается нечётное число раз. Выведите его.', stdin: '7 3 3 7 7', expected: '7' },
  'array-diff': { brief: 'первая строка — элементы A, вторая — элементы B. Выведите элементы A, которых нет в B, сохранив порядок.', stdin: '1 2 2 3\n2', expected: '1 3' },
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

function CheckboxFilter({ label, values, options, onToggle, className = '' }: { label: string; values: string[]; options: { value: string; label: string }[]; onToggle: (value: string) => void; className?: string }) {
  return <details className={`task-group ${className}`} open>
    <summary>{label}</summary>
    <div className={`codewars-checkbox-options ${className === 'codewars-difficulty-filter' ? 'codewars-difficulty-options' : ''}`}>{options.map(option => <label key={option.value}><input type="checkbox" checked={values.includes(option.value)} onChange={() => onToggle(option.value)}/><span>{option.label}</span></label>)}</div>
  </details>
}

function CodewarsFilterSelect({ id, label, value, options, onChange }: { id: string; label: string; value: string; options: { value: string; label: string }[]; onChange: (value: string) => void }) {
  const [query, setQuery] = useState('')
  const filtered = options.filter(item => `${item.label} ${item.value}`.toLowerCase().includes(query.trim().toLowerCase()))
  const [isOpen, setIsOpen] = useState(false)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const optionsId = `${id}-options`
  const selectedLabel = options.find(option => option.value === value)?.label ?? options[0]?.label ?? ''

  return <div className="codewars-filter-field" onKeyDown={event => {
    if (event.key === 'Escape' && isOpen) {
      event.preventDefault()
      setIsOpen(false)
      triggerRef.current?.focus()
    }
  }} onBlur={event => {
    const nextTarget = event.relatedTarget
    if (!(nextTarget instanceof Node) || !event.currentTarget.contains(nextTarget)) setIsOpen(false)
  }}>
    <span className="codewars-filter-label" id={`${id}-label`}>{label}</span>
    <button ref={triggerRef} type="button" className="codewars-filter-trigger" aria-expanded={isOpen} aria-controls={isOpen ? optionsId : undefined} aria-labelledby={`${id}-label ${id}-value`} onClick={() => { setQuery(''); setIsOpen(open => !open) }}>
      <span id={`${id}-value`}>{selectedLabel}</span><span className={`codewars-filter-chevron${isOpen ? ' is-open' : ''}`} aria-hidden="true">⌄</span>
    </button>
    {isOpen && <div className="codewars-filter-options" id={optionsId} role="group" aria-label={`${label} — варианты`}>
      <input type="search" autoFocus aria-label={`Поиск · ${label}`} placeholder="Поиск…" value={query} onChange={event => setQuery(event.target.value)}/>
      {!filtered.length && <span>Нет совпадений</span>}
      {filtered.map(option => <button key={option.value || 'all'} type="button" className={option.value === value ? 'is-selected' : ''} aria-pressed={option.value === value} onClick={() => { onChange(option.value); setIsOpen(false); triggerRef.current?.focus() }}>{option.label}</button>)}
    </div>}
  </div>
}

function toggleFilterValue(current: string[], value: string) {
  return current.includes(value) ? current.filter(item => item !== value) : [...current, value]
}

export default function PreparationTab({ embedded = false, mode = 'codewars' }: { embedded?: boolean; mode?: 'codewars' | 'ai' }) {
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
  const [showFilters, setShowFilters] = useState(false)
  const [codewarsQuery, setCodewarsQuery] = useState('')
  const [codewarsLanguage, setCodewarsLanguage] = useState('')
  const [codewarsCategoriesSelected, setCodewarsCategoriesSelected] = useState<string[]>([])
  const [codewarsDifficultiesSelected, setCodewarsDifficultiesSelected] = useState<string[]>([])
  const [codewarsSkill, setCodewarsSkill] = useState('')
  const [codewarsPage, setCodewarsPage] = useState(1)
  const [selectedCodeTask, setSelectedCodeTask] = useState<CodewarsChallenge | null>(null)
  const [conditionTask, setConditionTask] = useState<CodewarsChallenge | null>(null)
  const [codewarsHistory, setCodewarsHistory] = useState<CodewarsHistory[]>([])

  async function loadHistory() {
    try { const response = await fetch('/api/v1/assistant/practice/sessions'); if (response.ok) setHistory(await response.json() as PracticeHistory[]) } catch { /* History stays available for retry. */ }
  }
  useEffect(() => { if (mode === 'ai') void loadHistory() }, [mode])
  useEffect(() => {
    if (mode !== 'codewars') return
    let active = true
    fetch('/api/v1/preparation/codewars').then(async response => {
      const data = await response.json() as CodewarsChallenge[] | { error?: string }
      if (!response.ok) throw new Error(!Array.isArray(data) && data.error ? data.error : 'Не удалось загрузить задачи')
      if (active) setCodewars(data as CodewarsChallenge[])
    }).catch(reason => { if (active) setCodewarsError(reason instanceof Error ? reason.message : 'Codewars сейчас недоступен') })
      .finally(() => { if (active) setCodewarsLoading(false) })
    return () => { active = false }
  }, [mode])
  const loadCodewarsHistory = async () => {
    try { const response = await fetch('/api/v1/preparation/codewars/history'); if (response.ok) setCodewarsHistory(await response.json() as CodewarsHistory[]) } catch { /* History is supplementary to the editor. */ }
  }
  useEffect(() => { if (mode === 'codewars') void loadCodewarsHistory() }, [mode])
  const codewarsLanguages = [...new Set(codewars.flatMap(item => item.languages))].sort((a, b) => a.localeCompare(b))
  const codewarsCategories = [...new Set(codewars.map(item => item.category).filter(Boolean))].sort()
  const codewarsSkills = [...new Set(codewars.flatMap(item => item.tags))].sort((a, b) => codewarsTagLabel(a).localeCompare(codewarsTagLabel(b), 'ru'))
  const visibleCodewars = codewars.filter(item => {
    const query = codewarsQuery.trim().toLocaleLowerCase()
    const text = `${item.name} ${codewarsCategoryLabels[item.category] || item.category} ${item.tags.map(codewarsTagLabel).join(' ')} ${item.tags.join(' ')}`.toLocaleLowerCase()
    return (!query || text.includes(query)) && (!codewarsLanguage || item.languages.some(language => language.toLocaleLowerCase() === codewarsLanguage.toLocaleLowerCase())) && (!codewarsCategoriesSelected.length || codewarsCategoriesSelected.includes(item.category)) && (!codewarsDifficultiesSelected.length || codewarsDifficultiesSelected.includes(codewarsDifficulty(item.rank?.name))) && (!codewarsSkill || item.tags.some(tag => tag.toLocaleLowerCase() === codewarsSkill.toLocaleLowerCase()))
  })
  const applied = [
    ...codewarsCategoriesSelected.map(value => ({ label: codewarsCategoryLabels[value] || value, clear: () => setCodewarsCategoriesSelected(items => items.filter(item => item !== value)) })),
    ...codewarsDifficultiesSelected.map(label => ({ label, clear: () => setCodewarsDifficultiesSelected(items => items.filter(item => item !== label)) })),
    { label: codewarsTagLabel(codewarsSkill), clear: () => setCodewarsSkill('') },
    { label: codewarsLanguage, clear: () => setCodewarsLanguage('') },
  ].filter(item => item.label)
  function resetTasks() {
    setCodewarsPage(1)
    setCodewarsQuery('')
    applied.forEach(item => item.clear())
  }
  const codewarsPageSize = 6
  const codewarsPageCount = Math.max(1, Math.ceil(visibleCodewars.length / codewarsPageSize))
  const currentCodewarsPage = Math.min(codewarsPage, codewarsPageCount)
  const pagedCodewars = visibleCodewars.slice((currentCodewarsPage - 1) * codewarsPageSize, currentCodewarsPage * codewarsPageSize)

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
    {mode === 'codewars' && <section className="codewars-library service-card">
      {!selectedCodeTask && <div className="task-heading">
        <h2>Задачи <span aria-live="polite">{!codewarsLoading && !codewarsError && visibleCodewars.length}</span></h2>
        <a className="codewars-source-link" href="https://www.codewars.com/kata/" target="_blank" rel="noreferrer">На Codewars ↗</a>
      </div>}
      <div className={selectedCodeTask ? 'task-open' : 'codewars-browser-layout'}>
       <div className="codewars-results-column">
        {!selectedCodeTask && <label className="codewars-search-filter">Поиск задач<input value={codewarsQuery} onChange={event => { setCodewarsQuery(event.target.value); setCodewarsPage(1) }} placeholder="Название, тема или навык"/></label>}
        {!selectedCodeTask && applied.length > 0 && <div className="task-applied">{applied.map((item,index) =>
          <button type="button" key={index} onClick={() => { item.clear(); setCodewarsPage(1) }} aria-label={`Убрать фильтр ${item.label}`}>{item.label} ×</button>
        )}</div>}
        {codewarsLoading ? <p className="codewars-status">Загружаем подборку Codewars…</p> : codewarsError ? <p className="codewars-status" role="status">{codewarsError}</p> : selectedCodeTask ? <CodewarsRunner key={selectedCodeTask.slug} task={selectedCodeTask} initialLanguage={codewarsLanguage} onBack={() => setSelectedCodeTask(null)} onAttempt={loadCodewarsHistory}/> : pagedCodewars.length ? <><div className="codewars-grid">{pagedCodewars.map(item => { const skills = item.tags.map(tag => ({ tag, label: codewarsTagLabel(tag) })).filter(tag => tag.label); return <article className="codewars-card" key={item.slug}><div className="codewars-card-meta"><span>{codewarsCategoryLabels[item.category] || 'Задача'}</span><span>{codewarsDifficulty(item.rank?.name)}</span></div><h3>{item.name}</h3>{skills.length > 0 && <><p className="codewars-card-label">Навыки для решения</p><div className="codewars-tags">{skills.map(({ tag, label }) => <span key={tag}>{label}</span>)}</div></>}<div className="codewars-card-actions"><button type="button" onClick={() => setSelectedCodeTask(item)}>Решить</button><button className="codewars-condition-link" type="button" onClick={() => setConditionTask(item)}>Условие</button></div></article>})}</div>{codewarsPageCount > 1 && <nav className="codewars-pagination" aria-label="Страницы заданий"><button type="button" disabled={currentCodewarsPage === 1} onClick={() => setCodewarsPage(page => Math.max(1, page - 1))} aria-label="Предыдущая страница">←</button><span>{currentCodewarsPage} / {codewarsPageCount}</span><button type="button" disabled={currentCodewarsPage === codewarsPageCount} onClick={() => setCodewarsPage(page => Math.min(codewarsPageCount, page + 1))} aria-label="Следующая страница">→</button></nav>}</> : <p className="codewars-status">По этому запросу задач не найдено. Попробуйте изменить фильтры.</p>}
       </div>
       {!selectedCodeTask && <aside className="codewars-filter-panel">
        <div className="task-filter-head"><h3>Фильтры</h3>
          <button type="button" className="task-filter-toggle" aria-expanded={showFilters} aria-controls="task-filters" onClick={() => setShowFilters(!showFilters)}>Фильтры {applied.length || ''} {showFilters ? '−' : '+'}</button>
          <button type="button" disabled={!applied.length && !codewarsQuery} onClick={resetTasks}>Сбросить всё</button>
        </div>
       <div className="codewars-filters" id="task-filters" data-open={showFilters}>
        <CheckboxFilter label="Тип задачи" values={codewarsCategoriesSelected} options={codewarsCategories.map(category => ({ value: category, label: codewarsCategoryLabels[category] || category }))} onToggle={value => { setCodewarsCategoriesSelected(current => toggleFilterValue(current, value)); setCodewarsPage(1) }}/>
        <CheckboxFilter className="codewars-difficulty-filter" label="Сложность" values={codewarsDifficultiesSelected} options={['Начальный уровень', 'Базовый уровень', 'Средний уровень', 'Продвинутый уровень', 'Экспертный уровень'].map(level => ({ value: level, label: level }))} onToggle={value => { setCodewarsDifficultiesSelected(current => toggleFilterValue(current, value)); setCodewarsPage(1) }}/>
        <div><CodewarsFilterSelect id="codewars-skill" label="Навык" value={codewarsSkill} options={[{ value: '', label: 'Все навыки' }, ...codewarsSkills.filter(skill => codewarsTagLabel(skill)).map(skill => ({ value: skill, label: codewarsTagLabel(skill) }))]} onChange={value => { setCodewarsSkill(value); setCodewarsPage(1) }}/></div>
        <div><CodewarsFilterSelect id="codewars-language" label="Язык решения" value={codewarsLanguage} options={[{ value: '', label: 'Любой язык' }, ...codewarsLanguages.map(language => ({ value: language, label: language }))]} onChange={value => { setCodewarsLanguage(value); setCodewarsPage(1) }}/></div>
       </div></aside>}
      </div>
      {conditionTask && <div className="codewars-condition-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setConditionTask(null) }}><section className="codewars-condition-modal" role="dialog" aria-modal="true" aria-labelledby="codewars-condition-title"><div className="codewars-condition-modal-heading"><div><p className="jobs-eyebrow">ПОЛНОЕ УСЛОВИЕ</p><h2 id="codewars-condition-title">{conditionTask.name}</h2></div><button type="button" onClick={() => setConditionTask(null)} aria-label="Закрыть условие">×</button></div>{conditionTask.description ? <pre>{conditionTask.description}</pre> : <p>Подробное условие для этой задачи не удалось загрузить. Откройте оригинал на Codewars.</p>}<a href={conditionTask.url} target="_blank" rel="noreferrer">Открыть задачу на Codewars</a></section></div>}
    </section>}

    {mode === 'codewars' && !selectedCodeTask && <section className="codewars-history service-card"><div><p className="jobs-eyebrow">ВАШ ПРОГРЕСС</p><h2>История запусков</h2></div>{codewarsHistory.length ? <div className="codewars-history-list">{codewarsHistory.map(item => <article key={item.id}><strong>{item.taskName}</strong><span>{item.language} · {item.result === 'sample_passed' ? 'учебный пример пройден' : item.result === 'sample_failed' ? 'учебный пример не пройден' : item.result === 'error' ? 'ошибка выполнения' : 'код выполнен'}</span><small>{new Date(item.createdAt).toLocaleString('ru-RU')}</small></article>)}</div> : <p>Запуски задач в редакторе появятся здесь.</p>}</section>}

    {mode === 'ai' && <><section className="practice-dialog service-card">
      <div className="practice-dialog-heading"><div><p className="jobs-eyebrow">ТРЕНАЖЁР С ЛОКАЛЬНОЙ МОДЕЛЬЮ</p><h2>Интервью на вашу тему</h2><p>Назовите тему или должность. После каждого ответа вы получите оценку до 10 баллов, разбор и пример ответа.</p></div>{session && <div className="practice-head-actions">{session.status === 'active' && <button className="practice-new" type="button" disabled={busy} onClick={() => void completeSession()}>Завершить</button>}<button className="practice-new" type="button" onClick={() => { setSession(null); setError('') }}>Новое прохождение</button></div>}</div>
      {!session ? <form className="practice-start" onSubmit={startPractice}>
        <label>Сценарий<select value={scenario} onChange={event => setScenario(event.target.value)}><option value="technical">Технический вопрос</option><option value="interview">Собеседование</option><option value="general">Поиск работы и коммуникация</option></select></label>
        <label>Тема или роль<input value={topic} onChange={event => setTopic(event.target.value)} maxLength={240} required placeholder="Например: React, стажировка аналитика, Junior Python"/></label>
        <button className="service-primary" disabled={busy || !topic.trim()}>{busy ? 'Готовим первый вопрос…' : 'Получить первый вопрос'}</button>
        {busy && <p className="practice-wait">Локальная модель составляет вопрос. Обычно это занимает 10–15 секунд.</p>}
      </form> : <>
        <div className="practice-session-meta"><span>{session.topic}</span><strong>Средняя оценка {session.totalScore.toFixed(1)} / 10</strong></div>
        <div className="practice-conversation" aria-live="polite">{session.turns.map(turn => <article className="practice-turn" key={turn.position}>
          <div className="practice-question-bubble"><small>ВОПРОС {turn.position}</small><p>{turn.question}</p></div>
          {turn.userAnswer && <><div className="practice-answer-bubble"><small>ВАШ ОТВЕТ</small><p>{turn.userAnswer}</p></div><div className="practice-evaluation"><div className="practice-score"><strong>{turn.score?.toFixed(1)}</strong><span>/ 10</span></div><p>{turn.shortFeedback}</p><button type="button" className="practice-details-toggle" onClick={() => setOpenDetails(openDetails === turn.position ? null : turn.position)}>{openDetails === turn.position ? 'Скрыть подробный разбор' : 'Показать эталон и подробный ответ'}</button>{openDetails === turn.position && <div className="practice-detailed"><strong>Краткий эталонный ответ</strong><p>{turn.referenceAnswer}</p><strong>Подробный разбор</strong><p>{turn.detailedAnswer}</p></div>}</div></>}
        </article>)}</div>
        {session.status === 'completed' ? <p className="practice-wait">Прохождение завершено. Оно сохранено в вашей истории.</p> : session.turns.at(-1)?.userAnswer ? <button className="service-primary practice-next" type="button" disabled={busy} onClick={() => void nextQuestion()}>{busy ? 'Модель готовит следующий вопрос…' : 'Следующий вопрос'}</button> : <form className="practice-answer-form" onSubmit={submitAnswer}><label htmlFor="practice-answer">Ваш ответ</label><AutoGrowTextarea id="practice-answer" value={answer} onChange={event => setAnswer(event.target.value)} rows={3} maxLength={4000} placeholder="Ответьте своими словами — дословно повторять эталон не нужно." disabled={busy}/><button className="service-primary" disabled={busy || !answer.trim()}>{busy ? 'Модель разбирает ответ…' : 'Отправить ответ'}</button></form>}
        {busy && <p className="practice-wait">Модель работает локально; обычно ожидание занимает 10–15 секунд.</p>}
      </>}
      {error && <p className="practice-error" role="alert">{error}</p>}
    </section>

    <section className="practice-history"><div><p className="jobs-eyebrow">ВАШ ПРОГРЕСС</p><h2>История подготовки с ИИ</h2></div>{history.length ? history.map(item => <button type="button" className="practice-history-item" key={item.id} disabled={busy} onClick={() => void openHistory(item.id)}><span><strong>{item.topic}</strong><small>{new Date(item.createdAt).toLocaleString('ru-RU')} · {item.questionCount} вопросов · {item.status === 'active' ? 'продолжается' : 'завершено'}</small></span><b>{item.totalScore.toFixed(1)} / 10</b></button>) : <p>Здесь появятся ваши прохождения. Вопросы и ответы сохраняются только в истории этого аккаунта.</p>}</section></>}
  </section>
}

function CodewarsRunner({ task, initialLanguage, onBack, onAttempt }: { task: CodewarsChallenge; initialLanguage: string; onBack: () => void; onAttempt: () => Promise<void> }) {
  const [pane, setPane] = useState<'brief' | 'code'>('brief')
  const drafts = useRef<Record<string,string>>({})
  const [language, setLanguage] = useState(runnerLanguages.find(lang => lang === initialLanguage.toLowerCase()) ?? 'python')
  const [source, setSource] = useState(starterCode[language])
  const brief = taskBriefs[task.slug]
  const [stdin, setStdin] = useState(brief?.stdin ?? '')
  const [result, setResult] = useState<RunnerResult | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [translationAttempt, setTranslationAttempt] = useState(0)
  const [translation, setTranslation] = useState('')
  const [translationBusy, setTranslationBusy] = useState(false)
  const [translationError, setTranslationError] = useState('')
  const [assistantQuestion, setAssistantQuestion] = useState('')
  const [assistantAnswer, setAssistantAnswer] = useState('')
  const [assistantTurns, setAssistantTurns] = useState<CodewarsHelpTurn[]>([])
  const [assistantBusy, setAssistantBusy] = useState(false)
  const [assistantError, setAssistantError] = useState('')
  const expected = brief?.expected ?? ''
  const actual = result?.stdout?.replace(/\r\n/g, '\n').trimEnd() ?? ''
  const correct = Boolean(result && result.status?.id === 3 && actual.trim() === expected.trim())

  useEffect(() => {
    if (!task.description) return
    let active = true
    setTranslation(''); setTranslationError(''); setTranslationBusy(true)
    fetch('/api/v1/preparation/codewars/help', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'translate', name: task.name, description: task.description }) })
      .then(async response => { const data = await response.json() as { translation?: string; error?: string }; if (!response.ok) throw new Error(data.error || 'Не удалось перевести условие'); if (active) setTranslation(data.translation || '') })
      .catch(reason => { if (active) setTranslationError(reason instanceof Error ? reason.message : 'Не удалось перевести условие') })
      .finally(() => { if (active) setTranslationBusy(false) })
    return () => { active = false }
  }, [task.slug, task.name, task.description, translationAttempt])

  async function askAssistant(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const question = assistantQuestion.trim()
    if (!question || assistantBusy) return
    setAssistantBusy(true); setAssistantError(''); setAssistantAnswer('')
    try {
      const recentTurns = assistantTurns.slice(-9).map(turn => ({ ...turn, content: turn.content.slice(-1600) }))
      const response = await fetch('/api/v1/preparation/codewars/help', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'ask', name: task.name, description: task.description, translation, question, messages: [...recentTurns, { role: 'user', content: question }] }) })
      const data = await response.json() as { answer?: string; error?: string }
      if (!response.ok) throw new Error(data.error || 'Помощник не смог ответить')
      setAssistantAnswer(data.answer || 'Не удалось получить объяснение. Попробуйте переформулировать вопрос.')
      setAssistantTurns(turns => [...turns, { role: 'user' as const, content: question }, { role: 'assistant' as const, content: data.answer || '' }].slice(-10))
      setAssistantQuestion('')
    } catch (reason) { setAssistantError(reason instanceof Error ? reason.message : 'Локальная модель недоступна') }
    finally { setAssistantBusy(false) }
  }

  async function run(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError(''); setResult(null)
    try {
      const response = await fetch('/api/v1/preparation/codewars/execute', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ language, source, stdin }) })
      const data = await response.json() as RunnerResult & { error?: string }
      if (!response.ok) throw new Error(data.error || 'Не удалось запустить код')
      setResult(data)
      const resultKind = data.status?.id !== 3 ? 'error' : brief ? (data.stdout?.replace(/\r\n/g, '\n').trim() === expected.trim() ? 'sample_passed' : 'sample_failed') : 'executed'
      try {
        const historyResponse = await fetch('/api/v1/preparation/codewars/history', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ slug: task.slug, taskName: task.name, language, result: resultKind }) })
        if (historyResponse.ok) await onAttempt()
        else setError('Код выполнен, но запуск не удалось сохранить в истории.')
      } catch { setError('Код выполнен, но запуск не удалось сохранить в истории.') }
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Сервис запуска кода недоступен') }
    finally { setBusy(false) }
  }

  return <div className="codewars-workspace" id="jobly-code-editor">
    <div className="task-heading">
      <button type="button" className="practice-new" onClick={onBack}>← К задачам</button>
      <h2>{task.name}</h2><span>{task.rank?.name}</span>
    </div>
    <div className="task-switch">
      <button aria-pressed={pane === 'brief'} onClick={() => setPane('brief')}>Условие</button>
      <button aria-pressed={pane === 'code'} onClick={() => setPane('code')}>Редактор</button>
    </div>
    <div className="task-split" data-pane={pane}>
    <div className="task-instructions">
    {brief ? <p className="codewars-brief">{brief.brief[0].toUpperCase() + brief.brief.slice(1)}</p> : <p className="codewars-brief">Полное условие и примеры доступны ниже. Результат запуска показывает вывод программы; скрытые тесты Codewars здесь не проверяются.</p>}
    {task.description && <section className="codewars-condition-translation"><div className="codewars-translation-heading"><h4>Условие на русском</h4><span>{translationBusy ? 'Переводим…' : translation ? 'Переведено локальной моделью' : ''}</span></div>{translationError ? <div role="status">{translationError} <button type="button" className="practice-new" onClick={() => setTranslationAttempt(value => value + 1)}>Повторить перевод</button></div> : translation ? <div className="codewars-translation-text">{translation.split(/^```[^\n]*\n([\s\S]*?)^```[ \t]*$/gm).map((part,index) => index % 2 ? <pre key={index}>{part}</pre> : <span key={index}>{part}</span>)}</div> : translationBusy ? <p className="practice-wait">Локальная модель переводит условие…</p> : <p>Для этой задачи описание недоступно.</p>}<details className="codewars-full-description"><summary>Показать оригинал условия</summary><pre>{task.description}</pre><a href={task.url} target="_blank" rel="noreferrer">Открыть задачу на Codewars</a></details></section>}
    {brief && <div className="codewars-example"><span>Пример ввода</span><code>{brief.stdin}</code><span>Ожидаемый вывод</span><code>{brief.expected}</code></div>}
    <details className="codewars-ai-help"><summary>Подсказка от ИИ</summary>{assistantAnswer && <div className="codewars-ai-answer" aria-live="polite"><strong>Ответ помощника</strong><p>{assistantAnswer}</p></div>}<form onSubmit={askAssistant}><label htmlFor="codewars-assistant-question">Ваш вопрос</label><AutoGrowTextarea id="codewars-assistant-question" rows={2} maxLength={1500} value={assistantQuestion} onChange={event => setAssistantQuestion(event.target.value)} placeholder="Например: что требуется вернуть из функции?" disabled={assistantBusy}/><button className="practice-new" type="submit" disabled={assistantBusy || !assistantQuestion.trim()}>{assistantBusy ? 'Помощник думает…' : 'Объяснить и подсказать'}</button></form>{assistantBusy && <p className="practice-wait">Локальная модель готовит объяснение…</p>}{assistantError && <p className="practice-error" role="alert">{assistantError}</p>}</details>
    </div>
    <div className="task-editor">
    <form className="codewars-run-form" onSubmit={run}><label>Язык<select value={language} onChange={event => { const next = event.target.value; drafts.current[language] = source; setLanguage(next); setSource(drafts.current[next] ?? starterCode[next]); setResult(null) }}>{runnerLanguages.map(item => <option key={item} value={item}>{item}</option>)}</select></label><label>Ваш код<textarea className="codewars-source" value={source} onChange={event => { setSource(event.target.value); setResult(null) }} spellCheck={false} required /></label><label>Входные данные<textarea className="codewars-stdin" value={stdin} onChange={event => { setStdin(event.target.value); setResult(null) }} spellCheck={false} /></label><button className="service-primary" disabled={busy || !source.trim()}>{busy ? 'Выполняем…' : 'Запустить код'} <span>▶</span></button></form>
    {error && <p className="practice-error" role="alert">{error}</p>}{result && <div className="codewars-output" aria-live="polite"><div><strong>{result.status?.id === 3 ? (brief ? (correct ? 'Пример пройден' : 'Пример не пройден') : 'Код выполнен') : 'Результат выполнения'}</strong><span>{result.status?.description || 'Статус неизвестен'}{result.time ? ` · ${result.time} с` : ''}{result.memory ? ` · ${result.memory} КБ` : ''}</span></div>{result.stdout && <pre>{result.stdout}</pre>}{result.compile_output && <pre className="is-error">{result.compile_output}</pre>}{result.stderr && <pre className="is-error">{result.stderr}</pre>}{!result.stdout && !result.compile_output && !result.stderr && <pre>(программа ничего не вывела)</pre>}{brief && result.status?.id === 3 && !correct && <p>Ожидаемый вывод: <code>{expected}</code></p>}{brief && <p>Сравнение выполняется только с одним открытым учебным примером Jobly; это не результат скрытых тестов Codewars.</p>}</div>}
    <p className="codewars-privacy-note">Код отправляется на внешний сервис Judge0 CE для выполнения. Не вставляйте секреты и личные данные. Jobly не запускает скрытые тесты Codewars.</p>
    </div>
    </div>
  </div>
}
