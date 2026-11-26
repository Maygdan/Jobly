import type { Vacancy } from '../../../types'
import VacancyCard from './VacancyCard'

type Props = {
  vacancies: Vacancy[]
  status: 'loading' | 'ready' | 'error'
  view: 'grid' | 'list'
  reload: () => void
}

export default function VacancyResults({ vacancies, status, view, reload }: Props) {
  return <section className={`vacancy-results ${view === 'list' ? 'list-view' : 'grid-view'}`} aria-live="polite">
    {status === 'loading' && <div className="results-message">Ищем подходящие предложения…</div>}
    {status === 'error' && <div className="results-message error-state">
      <strong>Не получилось загрузить вакансии</strong>
      <p>Проверьте, что API и база данных запущены.</p>
      <button onClick={reload}>Попробовать снова</button>
    </div>}
    {status === 'ready' && vacancies.length === 0 && <div className="results-message">
      <strong>Пока ничего не найдено</strong>
      <p>Измените запрос или снимите часть фильтров.</p>
    </div>}
    {status === 'ready' && vacancies.map((vacancy) => <VacancyCard key={vacancy.id} vacancy={vacancy}/>)}
  </section>
}
