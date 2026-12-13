import { useState } from 'react'
import type { Vacancy } from '../../../types'
import { formatExcerpt, formatPublishedDate, formatSalary } from '../formatters'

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
    <p className="job-company">{vacancy.company}</p>
    <h3>{vacancy.title}</h3>
    <p className="job-description">{formatExcerpt(vacancy.description || vacancy.requirements)}</p>
    <div className="job-details">
      <span>⌖ {vacancy.location || 'Локация не указана'}</span>
      <span>{vacancy.remote ? 'Удалённо' : 'Формат не указан'}</span>
      {vacancy.experience && experienceLabels[vacancy.experience] && <span>{experienceLabels[vacancy.experience]}</span>}
      {vacancy.employmentForm && employmentLabels[vacancy.employmentForm] && <span>{employmentLabels[vacancy.employmentForm]}</span>}
      <span>{formatPublishedDate(vacancy.publishedAt)}</span>
    </div>
    <div className="job-card-bottom">
      <strong>{formatSalary(vacancy)}</strong>
      <a href={vacancy.url} target="_blank" rel="noreferrer">Подробнее <span>↗</span></a>
    </div>
  </article>
}
