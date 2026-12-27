import type { Vacancy } from '../../../types'
import VacancyCard from './VacancyCard'

type Props = {
  vacancies: Vacancy[]
  status: 'loading' | 'ready' | 'error'
  view: 'grid' | 'list'
  reload: () => void
  page: number
  setPage: (page: number) => void
  hasNextPage: boolean
  needsResumeForPreferences: boolean
  toggleFavorite: (vacancy: Vacancy) => void
}

export default function VacancyResults({ vacancies, status, view, reload, page, setPage, hasNextPage, needsResumeForPreferences, toggleFavorite }: Props) {
  return <section className={`vacancy-results ${view === 'list' ? 'list-view' : 'grid-view'}`} aria-live="polite">
    {status === 'loading' && Array.from({ length: 4 }, (_, index) => <div className="vacancy-skeleton" key={`vacancy-skeleton-${index}`} role="status" aria-label="Загружаем вакансию">
      <span className="skeleton skeleton-avatar"/><span className="skeleton skeleton-line short"/><span className="skeleton skeleton-line medium"/><span className="skeleton skeleton-line long"/><span className="skeleton skeleton-line long"/>
      <div className="skeleton-meta"><span className="skeleton"/><span className="skeleton"/><span className="skeleton"/></div>
    </div>)}
    {status === 'error' && <div className="results-message error-state">
      <strong>Не получилось загрузить вакансии</strong>
      <p>Проверьте, что API и база данных запущены.</p>
      <button onClick={reload}>Попробовать снова</button>
    </div>}
    {status === 'ready' && needsResumeForPreferences && <div className="results-message">
      <strong>Подбор по предпочтениям пока не настроен</strong>
      <p>Чтобы увидеть вакансии под ваши предпочтения, поделитесь информацией о себе — загрузите резюме.</p>
    </div>}
    {status === 'ready' && !needsResumeForPreferences && vacancies.length === 0 && <div className="results-message">
      <strong>Пока ничего не найдено</strong>
      <p>Измените запрос или снимите часть фильтров.</p>
    </div>}
    {status === 'ready' && vacancies.map((vacancy) => <VacancyCard key={vacancy.id} vacancy={vacancy} onToggleFavorite={() => toggleFavorite(vacancy)}/>)}
    {status === 'ready' && vacancies.length > 0 && <nav className="vacancy-pagination" aria-label="Навигация по вакансиям">
      <button type="button" onClick={() => setPage(Math.max(0, page - 1))} disabled={page === 0} aria-label="Предыдущая страница вакансий">←</button>
      <span>Страница {page + 1} · показано {vacancies.length}</span>
      <button type="button" onClick={() => setPage(page + 1)} disabled={!hasNextPage} aria-label="Следующая страница вакансий">→</button>
    </nav>}
  </section>
}
