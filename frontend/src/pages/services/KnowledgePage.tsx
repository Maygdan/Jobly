import { useState } from 'react'
import { articles } from '../../features/services/content'

export default function KnowledgePage() {
  const [query, setQuery] = useState('')
  const matchingArticles = articles.filter((article) =>
    `${article.category} ${article.title} ${article.text}`.toLowerCase().includes(query.toLowerCase()),
  )

  return <>
    <p className="jobs-eyebrow">УЧИТЕСЬ И РАСТИТЕ</p>
    <h1>База знаний</h1>
    <p className="service-lead">Практичные материалы для поиска работы и развития в IT.</p>
    <label className="knowledge-search">
      <span>⌕</span>
      <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Найти статью или тему"/>
    </label>
    <div className="article-grid">
      {matchingArticles.map((article) => <article className="service-card article-card" key={article.title}>
        <span className="article-category">{article.category}</span>
        <h2>{article.title}</h2>
        <p>{article.text}</p>
        <a href="/faq">Полезные вопросы <span>→</span></a>
      </article>)}
      {matchingArticles.length === 0 && <p className="service-empty">По этому запросу статей не найдено.</p>}
    </div>
  </>
}
