import { useEffect, useMemo, useState } from 'react'

type Article = { id: number; category: string; title: string; body: string; tags: string[]; sourceName?: string; sourceUrl?: string }
type Question = { id: number; title: string; body: string; track: string; role: string; level: number }
const levelNames = ['Начинающий', 'Базовый', 'Уверенный', 'Продвинутый', 'Эксперт']

export default function KnowledgePage() {
  const [query, setQuery] = useState('')
  const [activeCategory, setActiveCategory] = useState('Все темы')
  const [contentType, setContentType] = useState<'all' | 'articles' | 'questions'>('all')
  const [articles, setArticles] = useState<Article[]>([])
  const [questions, setQuestions] = useState<Question[]>([])
  const [articleState, setArticleState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [questionState, setQuestionState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [articlePage, setArticlePage] = useState(0)
  const [articleSlideDirection, setArticleSlideDirection] = useState<-1 | 0 | 1>(0)
  useEffect(() => {
    const controller = new AbortController()
    fetch('/api/v1/knowledge/articles', { signal: controller.signal })
      .then((response) => { if (!response.ok) throw new Error('Articles unavailable'); return response.json() as Promise<Article[]> })
      .then((items) => { setArticles(items); setArticleState('ready') })
      .catch((reason: Error) => { if (reason.name !== 'AbortError') setArticleState('error') })
    fetch('/api/v1/simulation/questions?role=all', { signal: controller.signal })
      .then((response) => { if (!response.ok) throw new Error('Questions unavailable'); return response.json() as Promise<Question[]> })
      .then((items) => { setQuestions(items); setQuestionState('ready') })
      .catch((reason: Error) => { if (reason.name !== 'AbortError') setQuestionState('error') })
    return () => controller.abort()
  }, [])
  const categories = useMemo(() => ['Все темы', ...Array.from(new Set(articles.map((article) => article.category))).sort((a, b) => a.localeCompare(b, 'ru'))], [articles])
  const matchingArticles = useMemo(() => articles.filter((article) =>
    (activeCategory === 'Все темы' || article.category === activeCategory)
    && `${article.category} ${article.title} ${article.body} ${article.tags.join(' ')} ${article.sourceName ?? ''}`.toLowerCase().includes(query.trim().toLowerCase()),
  ), [activeCategory, articles, query])
  const matchingQuestions = useMemo(() => questions.filter((question) => `${question.title} ${question.body} ${question.role}`.toLowerCase().includes(query.trim().toLowerCase())), [questions, query])
  const showArticles = contentType !== 'questions'
  const showQuestions = contentType !== 'articles'
  const articlePageCount = Math.ceil(matchingArticles.length / 4)
  useEffect(() => { setArticlePage(0); setArticleSlideDirection(0) }, [activeCategory, query, matchingArticles.length])
  function moveArticlePage(direction: -1 | 1) {
    if (articleSlideDirection !== 0 || articlePageCount <= 1) return
    setArticleSlideDirection(direction)
  }
  function finishArticleSlide() {
    if (articleSlideDirection === 0) return
    setArticlePage((current) => (current + articleSlideDirection + articlePageCount) % articlePageCount)
    setArticleSlideDirection(0)
  }

  return <>
    <p className="jobs-eyebrow">УЧИТЕСЬ И РАСТИТЕ</p>
    <h1>База знаний</h1>
    <p className="service-lead">Короткие конспекты Jobly, полезные материалы компаний и вопросы для тренировки. Выберите тему или найдите нужное по ключевым словам.</p>
    <div className="knowledge-search-row">
      <label className="knowledge-search"><span aria-hidden="true">⌕</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Найти статью, вопрос или тему" aria-label="Поиск по базе знаний"/><kbd>{articleState === 'loading' || questionState === 'loading' ? 'Загрузка…' : `${articles.length + questions.length} материалов`}</kbd></label>
      <div className="knowledge-toolbar" aria-label="Тип материалов">
        {[['all', 'Всё'], ['articles', 'Статьи'], ['questions', 'Задания']].map(([value, label]) => <button key={value} type="button" className={contentType === value ? 'active' : ''} aria-pressed={contentType === value} onClick={() => setContentType(value as typeof contentType)}>{label}</button>)}
      </div>
    </div>
    {showArticles && <section className="knowledge-section"><div className="knowledge-section-heading"><div><p className="jobs-eyebrow">ПОЛЕЗНЫЕ МАТЕРИАЛЫ</p><h2>Статьи и конспекты</h2></div><span>{articleState === 'ready' ? `${matchingArticles.length} из ${articles.length}` : '—'}</span></div>
      {articleState === 'ready' && articles.length > 0 && <div className="knowledge-categories" aria-label="Фильтр по теме">{categories.map((category) => <button type="button" key={category} className={activeCategory === category ? 'active' : ''} aria-pressed={activeCategory === category} onClick={() => setActiveCategory(category)}>{category}</button>)}</div>}
      {articleState === 'error' && <p className="service-load-error" role="alert">Не удалось загрузить статьи. Проверьте соединение с API и попробуйте обновить страницу.</p>}
      <div className="article-carousel">
        <button className="article-carousel-arrow" type="button" aria-label="Предыдущие статьи" disabled={matchingArticles.length <= 4} onClick={() => moveArticlePage(-1)}>‹</button>
        <div className="article-carousel-viewport">
          <div className={`article-carousel-track${articleSlideDirection ? ' is-sliding' : ''}`} style={{ transform: `translateX(${-40 - articleSlideDirection * 20}%)` }} onTransitionEnd={(event) => { if (event.target === event.currentTarget && event.propertyName === 'transform') finishArticleSlide() }}>
            {[-2, -1, 0, 1, 2].map((offset) => {
              const page = articlePageCount ? (articlePage + offset + articlePageCount * 2) % articlePageCount : 0
              const pageArticles = matchingArticles.slice(page * 4, page * 4 + 4)
              return <div className="article-carousel-slide" key={offset} aria-hidden={offset !== 0 && articleSlideDirection === 0}>
                <div className="article-grid">{pageArticles.map((article) => <article className="service-card article-card" key={`${offset}-${article.id}`}><span className="article-category">{article.category}</span><h2>{article.title}</h2><p>{article.body}</p><div className="article-tags">{article.tags.map((tag) => <span key={tag}>{tag}</span>)}</div>{article.sourceName && <div className="article-source-row"><span>{article.sourceName}</span>{article.sourceUrl && <a href={article.sourceUrl} target="_blank" rel="noopener noreferrer">Открыть материал <span aria-hidden="true">↗</span></a>}</div>}</article>)}</div>
              </div>
            })}
          </div>
        </div>        <button className="article-carousel-arrow" type="button" aria-label="Следующие статьи" disabled={matchingArticles.length <= 4} onClick={() => moveArticlePage(1)}>›</button>
      </div>
      {articlePageCount > 1 && <p className="article-carousel-status" aria-live="polite">Подборка {((articlePage + articleSlideDirection + articlePageCount) % articlePageCount) + 1} из {articlePageCount}</p>}
        {articleState === 'loading' && <p className="service-empty">Загружаем статьи…</p>}{articleState === 'ready' && articles.length === 0 && <p className="service-empty">Материалы скоро появятся.</p>}{articleState === 'ready' && articles.length > 0 && matchingArticles.length === 0 && <p className="service-empty">По этому запросу ничего не найдено. Измените тему или поисковую фразу.</p>}
      </section>}
    {showQuestions && <section className="knowledge-section"><div className="knowledge-section-heading"><div><p className="jobs-eyebrow">ВОПРОСЫ ИЗ СИМУЛЯЦИИ</p><h2>Тренировочные задания</h2></div><a href="/tests">Открыть симуляцию <span aria-hidden="true">→</span></a></div><div className="question-library">{matchingQuestions.map((question) => <article className="service-card library-question" key={question.id}><span className="article-category">{question.track === 'technical' ? 'Технический' : 'Общий'} · {levelNames[question.level - 1] ?? 'Уровень не указан'}</span><h3>{question.title}</h3><p>{question.body}</p></article>)}
        {questionState === 'loading' && <p className="service-empty">Загружаем тренировочные задания…</p>}{questionState === 'error' && <p className="service-load-error" role="alert">Не удалось загрузить вопросы симуляции.</p>}{questionState === 'ready' && questions.length > 0 && matchingQuestions.length === 0 && <p className="service-empty">Заданий по этому запросу нет.</p>}{questionState === 'ready' && questions.length === 0 && <p className="service-empty">Тренировочные задания пока не добавлены.</p>}
      </div></section>}
  </>
}
