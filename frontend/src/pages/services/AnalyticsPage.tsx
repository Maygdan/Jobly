import { useEffect, useState } from 'react'

type VacancySummary = { kind: string; remote?: boolean }
type Analytics = { total: number; internships: number; remote: number }

export default function AnalyticsPage() {
  const [analytics, setAnalytics] = useState<Analytics | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    fetch('/api/v1/vacancies?limit=100', { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error('Не удалось загрузить аналитику')
        return response.json() as Promise<VacancySummary[]>
      })
      .then((rows) => setAnalytics({
        total: rows.length,
        internships: rows.filter((row) => row.kind === 'internship').length,
        remote: rows.filter((row) => row.remote).length,
      }))
      .catch((error: Error) => {
        if (error.name !== 'AbortError') setAnalytics(null)
      })
    return () => controller.abort()
  }, [])

  return <>
    <p className="jobs-eyebrow">ОБЗОР ПРЕДЛОЖЕНИЙ</p>
    <h1>Аналитика</h1>
    <p className="service-lead">Краткая сводка по вакансиям, доступным в Jobly.</p>
    {analytics
      ? <div className="analytics-grid">
        {[
          ['Всего предложений', analytics.total],
          ['Стажировки', analytics.internships],
          ['Можно удалённо', analytics.remote],
        ].map(([label, value]) => <article className="service-card metric-card" key={label}>
          <span>{label}</span>
          <strong>{value}</strong>
          <a href="/">Перейти к вакансиям →</a>
        </article>)}
      </div>
      : <div className="service-card service-empty">
        <h2>Пока нет данных для сводки</h2>
        <p>Когда API станет доступно, здесь появятся текущие предложения и их распределение.</p>
        <a className="service-primary" href="/">Открыть вакансии →</a>
      </div>}
  </>
}
