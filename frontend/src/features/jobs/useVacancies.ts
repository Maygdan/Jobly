import { useEffect, useState } from 'react'
import type { Vacancy, VacancyFilters } from '../../types'
import { createVacancyQuery, hasDraftPreferenceProfile, vacanciesHaveNextPage, visibleVacancies } from './vacancyQuery'
const initialFilters: VacancyFilters = {
  q: '',
  kind: '',
  location: '',
  remote: false,
  sort: 'recent',
  experience: '',
  employment: '',
  salaryMin: '',
  salaryMax: '',
  preferences: false,
  favoritesOnly: false,
}

export function useVacancies() {
  const [filters, setFilters] = useState(initialFilters)
  const [vacancies, setVacancies] = useState<Vacancy[]>([])
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [view, setView] = useState<'grid' | 'list'>('grid')
  const [refresh, setRefresh] = useState(0)
  const [page, setPage] = useState(0)
  const [hasNextPage, setHasNextPage] = useState(false)
  const [totalCount, setTotalCount] = useState(0)
  const [preferenceName, setPreferenceName] = useState('Предпочтения')
  const [hasPreferenceProfile, setHasPreferenceProfile] = useState(false)

  useEffect(() => {
    const refreshPreferences = () => {
      fetch('/api/v1/preferences').then(r => r.ok ? r.json() as Promise<{enabled:boolean;name?:string;resumeId?:number;profile?:{searchTerms?:string[]}}> : null).then(value => {
        if (value) {
          const hasProfile = hasDraftPreferenceProfile(value)
          setHasPreferenceProfile(hasProfile)
          setFilters(current => ({ ...current, preferences: hasProfile && value.enabled }))
          setPreferenceName(value.name || 'Предпочтения')
        }
      }).catch(() => undefined)
    }
    refreshPreferences()
    window.addEventListener('jobly-preferences-updated', refreshPreferences)
    return () => window.removeEventListener('jobly-preferences-updated', refreshPreferences)
  }, [])

  useEffect(() => {
    if (filters.preferences && !hasPreferenceProfile) {
      setVacancies([])
      setTotalCount(0)
      setHasNextPage(false)
      setStatus('ready')
      return
    }
    if (filters.salaryMin && filters.salaryMax && Number(filters.salaryMin) > Number(filters.salaryMax)) {
      setVacancies([])
      setTotalCount(0)
      setHasNextPage(false)
      setStatus('ready')
      return
    }
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      const params = createVacancyQuery(filters, page)

      setStatus('loading')
      fetch(`/api/v1/vacancies?${params}`, { signal: controller.signal })
        .then((response) => {
          if (!response.ok) throw new Error('Не удалось загрузить вакансии')
          const count = Number(response.headers.get('X-Total-Count'))
          setTotalCount(Number.isFinite(count) ? count : 0)
          return response.json() as Promise<Vacancy[]>
        })
        .then((items) => {
          setHasNextPage(vacanciesHaveNextPage(items))
          setVacancies(visibleVacancies(items))
          setStatus('ready')
        })
        .catch((error: Error) => {
          if (error.name !== 'AbortError') { setTotalCount(0); setStatus('error') }
        })
    }, 220)

    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [filters, refresh, page, hasPreferenceProfile])

  function updateFilter<K extends keyof VacancyFilters>(key: K, value: VacancyFilters[K]) {
    setPage(0)
    setFilters((current) => ({ ...current, [key]: value }))
    if (key === 'preferences' && hasPreferenceProfile) {
      void fetch('/api/v1/preferences', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ enabled: value }) })
    }
  }

  function resetFilters() {
    if (filters.preferences && hasPreferenceProfile) updateFilter('preferences', false)
    setPage(0)
    setFilters(initialFilters)
  }

  function reload() {
    setRefresh((value) => value + 1)
  }

  async function toggleFavorite(vacancy: Vacancy) {
    const saved = !vacancy.saved
    setVacancies((current) => current.map((item) => item.id === vacancy.id ? { ...item, saved } : item))
    try {
      const response = await fetch(`/api/v1/vacancies/${vacancy.id}/favorite`, { method: saved ? 'PUT' : 'DELETE' })
      if (!response.ok) throw new Error('Не удалось обновить избранное')
      reload()
    } catch {
      setVacancies((current) => current.map((item) => item.id === vacancy.id ? { ...item, saved: vacancy.saved } : item))
    }
  }

  return {
    filters,
    updateFilter,
    resetFilters,
    vacancies,
    status,
    view,
    setView,
    page,
    setPage,
    hasNextPage,
    totalCount,
    toggleFavorite,
    preferenceName,
    needsResumeForPreferences: filters.preferences && !hasPreferenceProfile,
    reload,
  }
}
