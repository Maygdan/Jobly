import type { VacancyFilters } from '../../../types'

type Props = {
  filters: VacancyFilters
  updateFilter: <K extends keyof VacancyFilters>(key: K, value: VacancyFilters[K]) => void
  reload: () => void
}

export default function SearchPanel({ filters, updateFilter, reload }: Props) {
  return <section id="search" className="search-panel">
    <label className="search-field">
      <span>⌕</span>
      <input
        className="search-query-input"
        value={filters.q}
        onChange={(event) => updateFilter('q', event.target.value)}
        placeholder="Должность, компания или навык"
        aria-label="Поиск по вакансиям"
      />
      <kbd>Поиск</kbd>
    </label>
    <label className="location-field">
      <span>⌖</span>
      <input
        className="search-location-input"
        value={filters.location}
        onChange={(event) => updateFilter('location', event.target.value)}
        placeholder="Город или страна"
        aria-label="Город или страна"
      />
    </label>
    <button className="search-button" onClick={reload}>Найти работу <span>→</span></button>
  </section>
}
