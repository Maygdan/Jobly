import type { VacancyFilters } from '../../../types'

type Props = {
  count: number
  status: 'loading' | 'ready' | 'error'
  filters: VacancyFilters
  updateFilter: <K extends keyof VacancyFilters>(key: K, value: VacancyFilters[K]) => void
  resetFilters: () => void
  view: 'grid' | 'list'
  setView: (view: 'grid' | 'list') => void
  preferenceName?: string
}

export default function VacancyToolbar({ count, status, filters, updateFilter, resetFilters, view, setView, preferenceName = 'Предпочтения' }: Props) {
  const extraCount = [filters.experience, filters.employment, filters.salaryMin, filters.salaryMax].filter(Boolean).length
  return <div id="vacancies" className="results-heading">
    <h2>Предложения <span className="results-count">{status === 'ready' ? count.toLocaleString('ru-RU') : status === 'loading' ? 'Загрузка…' : ''}</span></h2>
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
      <label className="remote-filter preference-filter">
        <input type="checkbox" checked={filters.preferences} onChange={(event) => updateFilter('preferences', event.target.checked)}/>
        {preferenceName}
      </label>
      <label className="remote-filter">
        <input type="checkbox" checked={filters.favoritesOnly} onChange={(event) => updateFilter('favoritesOnly', event.target.checked)}/>
        Понравившиеся
      </label>
      <label className="sort-control">Сначала
        <select value={filters.sort} onChange={(event) => updateFilter('sort', event.target.value)}>
          <option value="recent">свежие</option>
          <option value="salary_desc">выше зарплата</option>
          <option value="salary_asc">ниже зарплата</option>
        </select>
      </label>
      <div className="view-switch" aria-label="Способ отображения">
        <button className={view === 'grid' ? 'selected' : ''} aria-pressed={view === 'grid'} onClick={() => setView('grid')} aria-label="Сетка">▦</button>
        <button className={view === 'list' ? 'selected' : ''} aria-pressed={view === 'list'} onClick={() => setView('list')} aria-label="Список">☰</button>
      </div>
      <button className="reset-filters" onClick={resetFilters}>Сбросить</button>
    </div>
    <details className="advanced-filters">
      <summary>Опыт, занятость и зарплата{extraCount > 0 && ` · ${extraCount}`}</summary>
      <div className="advanced-filter-grid">
        <label>Опыт работы
          <select value={filters.experience} onChange={(event) => updateFilter('experience', event.target.value)}>
            <option value="">Любой опыт</option>
            <option value="noExperience">Без опыта</option>
            <option value="between1And3">От 1 до 3 лет</option>
            <option value="between3And6">От 3 до 6 лет</option>
            <option value="moreThan6">Более 6 лет</option>
          </select>
        </label>
        <label>Занятость
          <select value={filters.employment} onChange={(event) => updateFilter('employment', event.target.value)}>
            <option value="">Любая</option>
            <option value="FULL">Полная</option>
            <option value="PART">Частичная</option>
            <option value="PROJECT">Проектная</option>
            <option value="FLY_IN_FLY_OUT">Вахта</option>
            <option value="VOLUNTEER">Волонтёрство</option>
          </select>
        </label>
        <label>Зарплата от, ₽
          <input type="number" min="0" step="5000" value={filters.salaryMin} onChange={(event) => updateFilter('salaryMin', event.target.value)} placeholder="Например, 60000"/>
        </label>
        <label>Зарплата до, ₽
          <input type="number" min="0" step="5000" value={filters.salaryMax} onChange={(event) => updateFilter('salaryMax', event.target.value)} placeholder="Например, 180000"/>
        </label>
      </div>
      {filters.salaryMin && filters.salaryMax && Number(filters.salaryMin) > Number(filters.salaryMax) && <p className="filter-validation">Зарплата «от» не может превышать зарплату «до».</p>}
    </details>
  </div>
}
