import { describe, expect, it } from 'vitest'
import type { Vacancy, VacancyFilters } from '../../types'
import { createVacancyQuery, hasDraftPreferenceProfile, vacanciesHaveNextPage, visibleVacancies } from './vacancyQuery'

const filters: VacancyFilters = {
  q: 'React',
  kind: 'internship',
  location: 'Москва',
  remote: true,
  sort: 'salary_desc',
  experience: 'noExperience',
  employment: 'full',
  salaryMin: '100000',
  salaryMax: '200000',
  preferences: true,
  favoritesOnly: false,
}

describe('vacancy pagination and query', () => {
  it('requests one extra row to determine whether another page exists', () => {
    const query = createVacancyQuery(filters, 2)

    expect(query.get('limit')).toBe('9')
    expect(query.get('offset')).toBe('16')
    expect(query.get('q')).toBe('React')
    expect(query.get('location')).toBe('Москва')
    expect(query.get('kind')).toBe('internship')
    expect(query.get('remote')).toBe('true')
    expect(query.get('experience')).toBe('noExperience')
    expect(query.get('employment')).toBe('full')
    expect(query.get('salary_min')).toBe('100000')
    expect(query.get('salary_max')).toBe('200000')
    expect(query.get('preferences')).toBe('true')
  })

  it('shows no more than eight vacancies even when the API returns the lookahead row', () => {
    const items = Array.from({ length: 9 }, (_, id) => ({ id } as Vacancy))

    expect(visibleVacancies(items)).toHaveLength(8)
    expect(vacanciesHaveNextPage(items)).toBe(true)
    expect(vacanciesHaveNextPage(items.slice(0, 8))).toBe(false)
  })

  it('adds the saved-vacancies filter only when enabled', () => {
    expect(createVacancyQuery({ ...filters, favoritesOnly: true }, 0).get('saved')).toBe('true')
    expect(createVacancyQuery(filters, 0).has('saved')).toBe(false)
  })

  it('allows chat profiles without uploads and requires nonempty search terms', () => {
    expect(hasDraftPreferenceProfile({ profile: { searchTerms: ['React'] } })).toBe(true)
    expect(hasDraftPreferenceProfile({ profile: { searchTerms: [' '] } })).toBe(false)
    expect(hasDraftPreferenceProfile({ resumeId: 7, profile: { searchTerms: [] } })).toBe(false)
    expect(hasDraftPreferenceProfile({ resumeId: 7, profile: { searchTerms: [' React '] } })).toBe(true)
  })
})
