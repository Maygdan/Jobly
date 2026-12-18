import { useEffect, useMemo, useState } from 'react'

type Article = { id: number; category: string; title: string; body: string; tags: string[]; sourceName?: string; sourceUrl?: string }

export default function KnowledgePage() {
  const [query, setQuery] = useState('')
  const [activeCategory, setActiveCategory] = useState('Все темы')
  const [articles, setArticles] = useState<Article[]>([])
  const [articleState, setArticleState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [articlePage, setArticlePage] = useState(0)
  const [slideDirection, setSlideDirection] = useState<-1 | 0 | 1>(0)

  useEffect(() => {
    const controller = new AbortController()
    fetch('/api/v1/knowledge/articles', { signal: controller.signal })
      .then((response) => { if (!response.ok) throw new Error('Articles unavailable'); return response.json() as Promise<Article[]> })
      .then((items) => { setArticles(items); setArticleState('ready') })
      .catch((reason: Error) => { if (reason.name !== 'AbortError') setArticleState('error') })
    return () => controller.abort()
  }, [])

  const categories = useMemo(() => ['Все темы', ...Array.from(new Set(articles.map((article) => article.category))).sort((a, b) => a.localeCompare(b, 'ru'))], [articles])
  const filteredArticles = useMemo(() => articles.filter((article) =>
    (activeCategory === 'Все темы' || article.category === activeCategory)
      && `${article.category} ${article.title} ${article.body} ${article.tags.join(' ')} ${article.sourceName ?? ''}`.toLowerCase().includes(query.trim().toLowerCase()),
  ), [activeCategory, articles, query])
  const pageCount = Math.ceil(filteredArticles.length / 4)

  useEffect(() => { setArticlePage(0); setSlideDirection(0) }, [activeCategory, query, filteredArticles.length])

  function movePage(direction: -1 | 1) {
    if (slideDirection !== 0 || pageCount <= 1) return
    setSlideDirection(direction)
  }

  function finishSlide() {
    if (!slideDirection || !pageCount) return
    setArticlePage((current) => (current + slideDirection + pageCount) % pageCount)
    setSlideDirection(0)
  }

  const offsets = pageCount >= 5 ? [-2, -1, 0, 1, 2] : pageCount === 4 ? [-2, -1, 0, 1] : pageCount === 3 ? [-1, 0, 1] : pageCount === 2 ? [0, 1] : []

  return <>
    <p className="jobs-eyebrow">Учитесь и растите</p>
    <h1>База знаний</h1>
    <p className="service-lead">Короткие конспекты Jobly и полезные материалы компаний. Выберите тему или найдите статью по ключевым словам.</p>
    <label className="knowledge-search">
      <span aria-hidden="true">⌕</span>
      <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Найти статью или тему" aria-label="Поиск по статьям" />
      <kbd>{articleState === 'loading' ? 'Загрузка…' : `${filteredArticles.length} статей`}</kbd>
    </label>
    <section className="knowledge-section">
      <div className="knowledge-section-heading"><div><p className="jobs-eyebrow">Полезные материалы</p><h2>Статьи и конспекты</h2></div></div>
      {articleState === 'ready' && articles.length > 0 && <div className="knowledge-categories" aria-label="Фильтр по теме">{categories.map((category) => <button type="button" key={category} className={activeCategory === category ? 'active' : ''} aria-pressed={activeCategory === category} onClick={() => setActiveCategory(category)}>{category}</button>)}</div>}
      {articleState === 'error' && <p className="service-load-error" role="alert">Не удалось загрузить статьи. Проверьте соединение и обновите страницу.</p>}
      {articleState === 'loading' && <p className="service-empty">Загружаем статьи…</p>}
      {articleState === 'ready' && articles.length === 0 && <p className="service-empty">Материалы пока не добавлены.</p>}
      {articleState === 'ready' && articles.length > 0 && filteredArticles.length === 0 && <p className="service-empty">По этому запросу ничего не найдено. Измените тему или поисковую фразу.</p>}
      {filteredArticles.length > 0 && <>
        <div className="article-carousel">
          <button className="article-carousel-arrow" type="button" aria-label="Предыдущие статьи" disabled={pageCount <= 1 || slideDirection !== 0} onClick={() => movePage(-1)}>‹</button>
          <div className="article-carousel-viewport">
            <div className={`article-carousel-track${slideDirection ? ' is-sliding' : ''}`} style={{ transform: `translateX(${-40 - slideDirection * 20}%)` }} onTransitionEnd={(event) => { if (event.target === event.currentTarget && event.propertyName === 'transform') finishSlide() }}>
              {[-2, -1, 0, 1, 2].map((offset) => {
                const page = pageCount ? (articlePage + offset + pageCount * 2) % pageCount : 0
                const slideArticles = filteredArticles.slice(page * 4, page * 4 + 4)
                return <div className="article-carousel-slide" key={offset} aria-hidden={offset !== 0 && slideDirection === 0}>
                  <div className="article-grid">{slideArticles.map((article) => <article className="service-card article-card" key={`${offset}-${article.id}`}>
                    <span className="article-category">{article.category}</span><h2>{article.title}</h2><p>{article.body}</p>
                    <div className="article-tags">{article.tags.map((tag) => <span key={tag}>{tag}</span>)}</div>
                    {article.sourceName && <div className="article-source-row"><span>{article.sourceName}</span>{article.sourceUrl && <a href={article.sourceUrl} target="_blank" rel="noopener noreferrer">Открыть материал <span aria-hidden="true">↗</span></a>}</div>}
                  </article>)}</div>
                </div>
              })}
            </div>
          </div>
          <button className="article-carousel-arrow" type="button" aria-label="Следующие статьи" disabled={pageCount <= 1 || slideDirection !== 0} onClick={() => movePage(1)}>›</button>
        </div>
        {offsets.length > 1 && <nav className="article-carousel-pagination" aria-label="Навигация по подборкам" aria-live="polite">{offsets.map((offset) => {
          const targetPage = (articlePage + slideDirection + pageCount) % pageCount
          const page = (targetPage + offset + pageCount) % pageCount
          return <button key={offset} className={`article-carousel-dot${offset === 0 ? ' active' : ''}`} type="button" style={{ gridColumn: offset + 3 }} aria-label={`Подборка ${page + 1}`} aria-current={offset === 0 ? 'page' : undefined} disabled={slideDirection !== 0} onClick={() => { if (offset !== 0) setSlideDirection(offset < 0 ? -1 : 1) }} />
        })}</nav>}
      </>}
    </section>
  </>
}
