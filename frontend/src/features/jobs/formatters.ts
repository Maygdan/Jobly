import type { Vacancy } from '../../types'

export function formatSalary(vacancy: Vacancy) {
  if (vacancy.salaryFrom == null && vacancy.salaryTo == null) return 'Зарплата не указана'
  const format = (amount: number) => new Intl.NumberFormat('ru-RU').format(amount)
  const range = vacancy.salaryFrom != null && vacancy.salaryTo != null
    ? `${format(vacancy.salaryFrom)}–${format(vacancy.salaryTo)}`
    : format((vacancy.salaryFrom ?? vacancy.salaryTo)!)
  const currency = vacancy.currency?.toUpperCase()
  const unit = !currency || currency === 'RUR' || currency === 'RUB' ? '₽' : currency
  const prefix = vacancy.salaryFrom == null ? 'до ' : vacancy.salaryTo == null ? 'от ' : ''
  return `${prefix}${range} ${unit}`
}

export function formatPublishedDate(value?: string) {
  return value
    ? new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long' }).format(new Date(value))
    : 'Дата не указана'
}

export function formatExcerpt(value?: string) {
  return value?.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 170)
    || 'Откройте вакансию, чтобы узнать больше об обязанностях и требованиях.'
}
