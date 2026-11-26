import { useEffect, useState } from 'react'
import type { Vacancy, VacancyFilters } from '../../types'

const initialFilters: VacancyFilters = {
  q: '',
  kind: '',
  location: '',
  remote: false,
  sort: 'recent',
}

export function useVacancies() {
  const [filters, setFilters] = useState(initialFilters)
  const [vacancies, setVacancies] = useState<Vacancy[]>([])
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [view, setView] = useState<'grid' | 'list'>('grid')
  const [refresh, setRefresh] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      const params = new URLSearchParams({
        limit: '100',
        q: filters.q,
        location: filters.location,
        sort: filters.sort,
      })
      if (filters.kind) params.set('kind', filters.kind)
      if (filters.remote) params.set('remote', 'true')

      setStatus('loading')
      fetch(`/api/v1/vacancies?${params}`, { signal: controller.signal })
        .then((response) => {
          if (!response.ok) throw new Error('Не удалось загрузить вакансии')
          return response.json() as Promise<Vacancy[]>
        })
        .then((items) => {
          setVacancies(items)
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
  }, [filters, refresh])

  function updateFilter<K extends keyof VacancyFilters>(key: K, value: VacancyFilters[K]) {
    setFilters((current) => ({ ...current, [key]: value }))
  }

  function resetFilters() {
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
    reload,
  }
}
