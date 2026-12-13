import { useEffect, useState } from 'react'
import type { Vacancy, VacancyFilters } from '../../types'
import { createVacancyQuery, vacanciesHaveNextPage, visibleVacancies } from './vacancyQuery'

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
}

export function useVacancies() {
  const [filters, setFilters] = useState(initialFilters)
  const [vacancies, setVacancies] = useState<Vacancy[]>([])
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [view, setView] = useState<'grid' | 'list'>('grid')
  const [refresh, setRefresh] = useState(0)
  const [page, setPage] = useState(0)
  const [hasNextPage, setHasNextPage] = useState(false)
  const [preferenceName, setPreferenceName] = useState('Предпочтения')

  useEffect(() => {
    const refreshPreferences = () => {
      fetch('/api/v1/preferences').then(r => r.ok ? r.json() as Promise<{enabled:boolean;name?:string}> : null).then(value => {
        if (value) { setFilters(current => ({ ...current, preferences: value.enabled })); setPreferenceName(value.name || 'Предпочтения') }
      }).catch(() => undefined)
    }
    refreshPreferences()
    window.addEventListener('jobly-preferences-updated', refreshPreferences)
    return () => window.removeEventListener('jobly-preferences-updated', refreshPreferences)
  }, [])

  useEffect(() => {
    if (filters.salaryMin && filters.salaryMax && Number(filters.salaryMin) > Number(filters.salaryMax)) {
      setVacancies([])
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
          return response.json() as Promise<Vacancy[]>
        })
        .then((items) => {
          setHasNextPage(vacanciesHaveNextPage(items))
          setVacancies(visibleVacancies(items))
          setStatus('ready')
        })
        .catch((error: Error) => {
          if (error.name !== 'AbortError') setStatus('error')
        })
    }, 220)

    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [filters, refresh, page])

  function updateFilter<K extends keyof VacancyFilters>(key: K, value: VacancyFilters[K]) {
    setPage(0)
    setFilters((current) => ({ ...current, [key]: value }))
    if (key === 'preferences') {
      void fetch('/api/v1/preferences', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ enabled: value }) })
    }
  }

  function resetFilters() {
    setPage(0)
    setFilters(initialFilters)
  }

  function reload() {
    setRefresh((value) => value + 1)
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
    preferenceName,
    reload,
  }
}
