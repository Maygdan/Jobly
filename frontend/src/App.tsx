import { useEffect, useState } from 'react'

type Vacancy = {
  id: number
  title: string
  company: string
  location?: string
  salaryFrom?: number
  salaryTo?: number
  currency?: string
  remote?: boolean
  url: string
  publishedAt?: string
}

function salaryLabel(vacancy: Vacancy) {
  if (!vacancy.salaryFrom && !vacancy.salaryTo) return 'Зарплата не указана'
  const amount = [vacancy.salaryFrom, vacancy.salaryTo].filter(Boolean).join(' — ')
  return `${amount} ${vacancy.currency ?? '₽'}`
}

export default function App() {
  const [vacancies, setVacancies] = useState<Vacancy[]>([])
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')

  useEffect(() => {
    fetch('/api/v1/vacancies')
      .then((response) => {
        if (!response.ok) throw new Error('API unavailable')
        return response.json() as Promise<Vacancy[]>
      })
      .then((items) => { setVacancies(items); setStatus('ready') })
      .catch(() => setStatus('error'))
  }, [])

  return (
    <div className="layout">
      <aside className="sidebar">
        <a className="brand" href="#top"><span className="brand-icon">J</span>jobly<span className="brand-dot">.</span></a>
        <p className="nav-caption">РАБОЧЕЕ ПРОСТРАНСТВО</p>
        <a className="nav-link active" href="#vacancies"><span>▦</span> Вакансии</a>
        <a className="nav-link" href="#resume"><span>▤</span> Моё резюме</a>
        <a className="nav-link" href="#learning"><span>✳</span> Подготовка</a>
        <div className="sidebar-note"><span className="status-dot" /> Jobly API</div>
      </aside>

      <main id="top" className="main">
        <header className="topbar"><span>Рабочее пространство <b>/</b> Вакансии</span><button className="profile">А</button></header>
        <section className="intro" id="vacancies">
          <div><p className="eyebrow">ВАША СЛЕДУЮЩАЯ ВОЗМОЖНОСТЬ</p><h1>Найдите работу,<br />которая подходит вам.</h1><p className="lead">Вакансии и стажировки в одном месте.</p></div>
          <div className="intro-art" aria-hidden="true"><span>✦</span><i>J</i></div>
        </section>

        <section className="toolbar"><div><strong>Подходящие вакансии</strong><span>{status === 'ready' ? `${vacancies.length} найдено` : 'Подключаемся к базе'}</span></div><button className="filter">☷ <span>Фильтры</span></button></section>

        {status === 'loading' && <div className="message">Загружаем вакансии…</div>}
        {status === 'error' && <div className="message error">Не удалось получить вакансии. Проверьте, запущены ли API и PostgreSQL.</div>}
        {status === 'ready' && vacancies.length === 0 && <div className="empty"><span>⌕</span><strong>Пока нет активных вакансий</strong><p>Когда вакансии появятся в базе, они отобразятся здесь.</p></div>}
        {status === 'ready' && vacancies.length > 0 && <div className="vacancy-list">{vacancies.map((vacancy) => (
          <article className="vacancy-card" key={vacancy.id}>
            <div className="company-mark">{vacancy.company.slice(0, 1).toUpperCase()}</div>
            <div className="vacancy-info"><div className="title-row"><h2>{vacancy.title}</h2>{vacancy.remote && <span className="tag">Удалённо</span>}</div><p>{vacancy.company} <span>·</span> {vacancy.location || 'Локация не указана'}</p><strong className="salary">{salaryLabel(vacancy)}</strong></div>
            <a className="open-link" href={vacancy.url} target="_blank" rel="noreferrer" aria-label={`Открыть вакансию: ${vacancy.title}`}>↗</a>
          </article>
        ))}</div>}
        <footer>Jobly <span>·</span> Поиск работы без лишнего шума</footer>
      </main>
    </div>
  )
}
