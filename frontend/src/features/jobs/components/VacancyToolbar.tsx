import type { VacancyFilters } from '../../../types'

type Props = {
  count: number
  status: 'loading' | 'ready' | 'error'
  filters: VacancyFilters
  updateFilter: <K extends keyof VacancyFilters>(key: K, value: VacancyFilters[K]) => void
  resetFilters: () => void
  view: 'grid' | 'list'
  setView: (view: 'grid' | 'list') => void
}

export default function VacancyToolbar({ count, status, filters, updateFilter, resetFilters, view, setView }: Props) {
  return <div id="vacancies" className="results-heading">
    <div>
      <p className="jobs-eyebrow">ВАША ЛЕНТА</p>
      <h2>Вакансии для вас</h2>
      <p className="results-count">{status === 'ready' ? `${count} предложений` : 'Подбираем предложения…'}</p>
    </div>
    <div className="result-controls">
      <label className="inline-filter">Тип
        <select value={filters.kind} onChange={(event) => updateFilter('kind', event.target.value)}>
          <option value="">Все</option>
          <option value="job">Работа</option>
          <option value="internship">Стажировка</option>
        </select>
      </label>
      <label className="remote-filter">
        <input type="checkbox" checked={filters.remote} onChange={(event) => updateFilter('remote', event.target.checked)}/>
        Удалённо
      </label>
      <label className="sort-control">Сначала
        <select value={filters.sort} onChange={(event) => updateFilter('sort', event.target.value)}>
          <option value="recent">свежие</option>
          <option value="salary_desc">выше зарплата</option>
          <option value="salary_asc">ниже зарплата</option>
        </select>
      </label>
      <div className="view-switch" aria-label="Способ отображения">
        <button className={view === 'grid' ? 'selected' : ''} onClick={() => setView('grid')} aria-label="Сетка">▦</button>
        <button className={view === 'list' ? 'selected' : ''} onClick={() => setView('list')} aria-label="Список">☰</button>
      </div>
      <button className="reset-filters" onClick={resetFilters}>Сбросить</button>
    </div>
  </div>
}
