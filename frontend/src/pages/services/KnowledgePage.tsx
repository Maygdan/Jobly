import { useEffect, useMemo, useState } from 'react'

type Article = { id: number; category: string; title: string; body: string; tags: string[]; sourceName?: string; sourceUrl?: string }
type Question = { id: number; title: string; body: string; track: string; role: string; level: number }
const levelNames = ['Начинающий', 'Базовый', 'Уверенный', 'Продвинутый', 'Эксперт']

export default function KnowledgePage() {
  const [query, setQuery] = useState('')
  const [articles, setArticles] = useState<Article[]>([])
  const [questions, setQuestions] = useState<Question[]>([])
  const [error, setError] = useState(false)
  const [loading, setLoading] = useState(true)
  useEffect(() => {
    const controller = new AbortController()
    Promise.all([
      fetch('/api/v1/knowledge/articles', { signal: controller.signal }).then((response) => { if (!response.ok) throw new Error('Articles unavailable'); return response.json() as Promise<Article[]> }),
      fetch('/api/v1/simulation/questions?role=frontend-react', { signal: controller.signal }).then((response) => { if (!response.ok) throw new Error('Questions unavailable'); return response.json() as Promise<Question[]> }),
    ]).then(([loadedArticles, loadedQuestions]) => { setArticles(loadedArticles); setQuestions(loadedQuestions); setLoading(false) }).catch((reason: Error) => { if (reason.name !== 'AbortError') { setError(true); setLoading(false) } })
    return () => controller.abort()
  }, [])
  const matchingArticles = useMemo(() => articles.filter((article) => `${article.category} ${article.title} ${article.body} ${article.tags.join(' ')}`.toLowerCase().includes(query.toLowerCase())), [articles, query])
  const matchingQuestions = useMemo(() => questions.filter((question) => `${question.title} ${question.body}`.toLowerCase().includes(query.toLowerCase())), [questions, query])

  return <>
    <p className="jobs-eyebrow">УЧИТЕСЬ И РАСТИТЕ</p>
    <h1>База знаний</h1>
    <p className="service-lead">Короткие конспекты и проверенные материалы от Хабра, Яндекса, X5 и других IT-команд.</p>
    <label className="knowledge-search"><span>⌕</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Найти статью, вопрос или тему"/></label>
    {error && <p className="service-load-error">Не удалось загрузить базу. Обновите страницу или проверьте соединение с API.</p>}
    <section className="knowledge-section"><div className="knowledge-section-heading"><div><p className="jobs-eyebrow">ПОЛЕЗНЫЕ МАТЕРИАЛЫ</p><h2>Статьи для подготовки</h2></div><span>{matchingArticles.length}</span></div><div className="article-grid">{matchingArticles.map((article) => <article className="service-card article-card" key={article.id}><span className="article-category">{article.category}</span><h2>{article.title}</h2><p>{article.body}</p><div className="article-tags">{article.tags.map((tag) => <span key={tag}>{tag}</span>)}</div>{article.sourceName && <div className="article-source-row"><span>{article.sourceName}</span>{article.sourceUrl && <a href={article.sourceUrl} target="_blank" rel="noopener noreferrer">Читать источник ↗</a>}</div>}</article>)}{loading && !articles.length && <p className="service-empty">Загружаем статьи…</p>}{!loading && !error && !articles.length && <p className="service-empty">Материалы пока не добавлены.</p>}{!loading && !!articles.length && !matchingArticles.length && <p className="service-empty">Статей по этому запросу нет.</p>}</div></section>
    <section className="knowledge-section"><div className="knowledge-section-heading"><div><p className="jobs-eyebrow">ВОПРОСЫ ИЗ СИМУЛЯЦИИ</p><h2>Тренировочные задания</h2></div><a href="/tests">Открыть симуляцию →</a></div><div className="question-library">{matchingQuestions.map((question) => <article className="service-card library-question" key={question.id}><span className="article-category">{question.track === 'technical' ? 'Технический' : 'Обычный'} · {levelNames[question.level - 1]}</span><h3>{question.title}</h3><p>{question.body}</p></article>)}{!error && !questions.length && <p className="service-empty">Загружаем вопросы…</p>}{!!questions.length && !matchingQuestions.length && <p className="service-empty">Заданий по этому запросу нет.</p>}</div></section>
  </>
}
