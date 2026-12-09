import { useEffect, useState } from 'react'
import type { Vacancy, VacancyFilters } from '../../types'

const PAGE_SIZE = 8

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
}

export function useVacancies() {
  const [filters, setFilters] = useState(initialFilters)
  const [vacancies, setVacancies] = useState<Vacancy[]>([])
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [view, setView] = useState<'grid' | 'list'>('grid')
  const [refresh, setRefresh] = useState(0)
  const [page, setPage] = useState(0)
  const [hasNextPage, setHasNextPage] = useState(false)

  useEffect(() => {
    if (filters.salaryMin && filters.salaryMax && Number(filters.salaryMin) > Number(filters.salaryMax)) {
      setVacancies([])
      setHasNextPage(false)
      setStatus('ready')
      return
    }
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      const params = new URLSearchParams({
        limit: String(PAGE_SIZE + 1),
        offset: String(page * PAGE_SIZE),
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

      setStatus('loading')
      fetch(`/api/v1/vacancies?${params}`, { signal: controller.signal })
        .then((response) => {
          if (!response.ok) throw new Error('Не удалось загрузить вакансии')
          return response.json() as Promise<Vacancy[]>
        })
        .then((items) => {
          setHasNextPage(items.length > PAGE_SIZE)
          setVacancies(items.slice(0, PAGE_SIZE))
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
    reload,
  }
}
