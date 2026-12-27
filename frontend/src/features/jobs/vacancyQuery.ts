import type { Vacancy, VacancyFilters } from '../../types'

export const VACANCY_PAGE_SIZE = 8

export function hasDraftPreferenceProfile(preferences: {
  resumeId?: number | null
  profile?: { searchTerms?: string[] }
}) {
  return Boolean(preferences.resumeId && preferences.profile?.searchTerms?.some((term) => term.trim()))
}

export function createVacancyQuery(filters: VacancyFilters, page: number) {
  const params = new URLSearchParams({
    limit: String(VACANCY_PAGE_SIZE + 1),
    offset: String(Math.max(0, page) * VACANCY_PAGE_SIZE),
    q: filters.q,
    location: filters.location,
    sort: filters.sort,
  })
  if (filters.kind) params.set('kind', filters.kind)
  if (filters.remote) params.set('remote', 'true')
  if (filters.experience) params.set('experience', filters.experience)
  if (filters.employment) params.set('employment', filters.employment)
  if (filters.salaryMin) params.set('salary_min', filters.salaryMin)
  if (filters.salaryMax) params.set('salary_max', filters.salaryMax)
  if (filters.preferences) params.set('preferences', 'true')
  if (filters.favoritesOnly) params.set('saved', 'true')
  return params
}

export function visibleVacancies(items: Vacancy[]) {
  return items.slice(0, VACANCY_PAGE_SIZE)
}

export function vacanciesHaveNextPage(items: Vacancy[]) {
  return items.length > VACANCY_PAGE_SIZE
}
