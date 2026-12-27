import { useState } from 'react'
import type { Vacancy } from '../../../types'
import { formatExcerpt, formatPublishedDate, formatSalary } from '../formatters'

const detailIcons = {
  location: 'M20 10q0 5-8 12Q4 15 4 10a8 8 0 1 1 16 0ZM15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  format: 'M3 4h18v13H3zM12 17v4M7 21h10',
  experience: 'M3 7h18v13H3zM8 7V4h8v3M3 12h18M10 12v2h4v-2',
  hours: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l3 2',
}

function DetailIcon({ name }: { name: keyof typeof detailIcons }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true"><path d={detailIcons[name]}/></svg>
}

export default function VacancyCard({ vacancy, onToggleFavorite }: { vacancy: Vacancy; onToggleFavorite: () => void }) {
  const [logoFailed, setLogoFailed] = useState(false)
  const isInternship = vacancy.kind === 'internship'
  const experienceLabels: Record<string, string> = {
    noExperience: 'Без опыта',
    between1And3: '1–3 года опыта',
    between3And6: '3–6 лет опыта',
    moreThan6: 'Более 6 лет опыта',
  }
  const employmentLabels: Record<string, string> = {
    FULL: 'Полная занятость',
    PART: 'Частичная занятость',
    PROJECT: 'Проектная работа',
    FLY_IN_FLY_OUT: 'Вахта',
    VOLUNTEER: 'Волонтёрство',
  }

  return <article className="job-card">
    <div className="job-card-top">
      <div className="company-avatar" aria-label={`Логотип компании ${vacancy.company}`}>
        {vacancy.companyLogoUrl && !logoFailed
          ? <img src={vacancy.companyLogoUrl} alt="" onError={() => setLogoFailed(true)}/>
          : <span>{vacancy.company.trim().replace(/^[^\p{L}\p{N}]+/u, '').slice(0, 1).toLocaleUpperCase('ru-RU') || '•'}</span>}
      </div>
      <p className="job-company">{vacancy.company}</p>
      <span className={`job-type ${isInternship ? 'internship' : ''}`}>{isInternship ? 'Стажировка' : 'Вакансия'}</span>
      <button
        type="button"
        title={vacancy.saved ? 'Убрать из понравившихся' : 'Добавить в понравившиеся'}
        aria-label={vacancy.saved ? 'Убрать из понравившихся' : 'Добавить в понравившиеся'}
        aria-pressed={Boolean(vacancy.saved)}
        className={`save-job${vacancy.saved ? ' saved' : ''}`}
        onClick={onToggleFavorite}
      >
        {vacancy.saved ? '♥' : '♡'}
      </button>
    </div>
    <h3>{vacancy.title}</h3>
    <strong className="job-salary">{formatSalary(vacancy)}</strong>
    <div className="job-details">
      <span><DetailIcon name="location"/>{vacancy.location || 'Локация не указана'}</span>
      <span><DetailIcon name="format"/>{vacancy.remote ? 'Удалённо' : 'Формат не указан'}</span>
      {vacancy.experience && experienceLabels[vacancy.experience] && <span><DetailIcon name="experience"/>{experienceLabels[vacancy.experience]}</span>}
      {vacancy.employmentForm && employmentLabels[vacancy.employmentForm] && <span><DetailIcon name="hours"/>{employmentLabels[vacancy.employmentForm]}</span>}
    </div>
    <p className="job-description">{formatExcerpt(vacancy.description || vacancy.requirements)}</p>
    <div className="job-card-bottom">
      <span>{formatPublishedDate(vacancy.publishedAt)}</span>
      <a href={vacancy.url} target="_blank" rel="noreferrer">Подробнее ↗</a>
    </div>
  </article>
}
