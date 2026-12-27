import type { VacancyFilters } from '../../../types'

type Props = {
  filters: VacancyFilters
  updateFilter: <K extends keyof VacancyFilters>(key: K, value: VacancyFilters[K]) => void
  reload: () => void
}

export default function SearchPanel({ filters, updateFilter, reload }: Props) {
  return <form role="search" onSubmit={event => { event.preventDefault(); reload() }} id="search" className="search-panel">
    <label className="search-field">
      <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg>
      <input
        className="search-query-input"
        value={filters.q}
        onChange={(event) => updateFilter('q', event.target.value)}
        placeholder="Должность, компания или навык"
        aria-label="Поиск по вакансиям"
      />
    </label>
    <label className="location-field">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 10q0 5-8 12Q4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>
      <input
        className="search-location-input"
        value={filters.location}
        onChange={(event) => updateFilter('location', event.target.value)}
        placeholder="Город или страна"
        aria-label="Город или страна"
      />
    </label>
    <button className="search-button" type="submit">Найти работу</button>
  </form>
}
