import type { Vacancy } from '../../../types'
import { formatExcerpt, formatPublishedDate, formatSalary } from '../formatters'

export default function VacancyCard({ vacancy }: { vacancy: Vacancy }) {
  const isInternship = vacancy.kind === 'internship'

  return <article className="job-card">
    <div className="job-card-top">
      <div className="company-avatar">{vacancy.company.trim().slice(0, 1).toUpperCase()}</div>
      <span className={`job-type ${isInternship ? 'internship' : ''}`}>{isInternship ? 'Стажировка' : 'Вакансия'}</span>
      <button
        className="save-job"
        title="Сохранить вакансию"
        aria-label="Сохранить вакансию"
        onClick={(event) => event.currentTarget.classList.toggle('saved')}
      >
        ♡
      </button>
    </div>
    <p className="job-company">{vacancy.company}</p>
    <h3>{vacancy.title}</h3>
    <p className="job-description">{formatExcerpt(vacancy.description || vacancy.requirements)}</p>
    <div className="job-details">
      <span>⌖ {vacancy.location || 'Локация не указана'}</span>
      <span>{vacancy.remote ? 'Удалённо' : 'Формат не указан'}</span>
      <span>{formatPublishedDate(vacancy.publishedAt)}</span>
    </div>
    <div className="job-card-bottom">
      <strong>{formatSalary(vacancy)}</strong>
      <a href={vacancy.url} target="_blank" rel="noreferrer">Подробнее <span>↗</span></a>
    </div>
  </article>
}
