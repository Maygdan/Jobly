export type Vacancy = {
  id: number
  title: string
  company: string
  companyLogoUrl?: string
  saved?: boolean
  location?: string
  salaryFrom?: number
  salaryTo?: number
  currency?: string
  experience?: string
  employmentForm?: string
  remote?: boolean
  url: string
  publishedAt?: string
  kind: 'job' | 'internship'
  description?: string
  requirements?: string
}

export type VacancyFilters = {
  q: string
  kind: string
  location: string
  remote: boolean
  sort: string
  experience: string
  employment: string
  salaryMin: string
  salaryMax: string
  preferences: boolean
  favoritesOnly: boolean
}

export type WorkspaceTab = 'vacancies' | 'resume' | 'preparation'

export type AuthUser = {
  id: number
  email: string
  fullName: string
}

export type ResumeDraft = {
  name: string
  email: string
  role: string
  experience: string
  skills: string
}
