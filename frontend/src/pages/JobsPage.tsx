import AccountActions from '../components/AccountActions'
import SiteMenu from '../components/SiteMenu'
import ProjectFooter from '../components/ProjectFooter'
import SearchPanel from '../features/jobs/components/SearchPanel'
import VacancyResults from '../features/jobs/components/VacancyResults'
import VacancyToolbar from '../features/jobs/components/VacancyToolbar'
import { useVacancies } from '../features/jobs/useVacancies'
import ResumeTab from '../features/workspace/ResumeTab'
import WorkspaceTabs from '../features/workspace/WorkspaceTabs'
import type { AuthUser, WorkspaceTab } from '../types'

type Props = {
  tab: WorkspaceTab
  user: AuthUser
}

export default function JobsPage({ tab, user }: Props) {
  const {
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
    needsResumeForPreferences,
    reload,
  } = useVacancies()

  return <div className="jobs-page">
    <header className="jobs-header">
      <SiteMenu/>
      <WorkspaceTabs activeTab={tab}/>
      <AccountActions user={user}/>
    </header>

    <main className="jobs-main">
      {tab === 'vacancies' && <>
        <div className="job-search">
          <section className="jobs-hero">
            <div>
              <p className="jobs-eyebrow">HeadHunter · обновляем ежедневно</p>
              <h1>Вакансии и стажировки в IT</h1>
              <a href="/?tab=resume#matching">Подобрать по резюме с ИИ <span aria-hidden="true">→</span></a>
            </div>
            <svg className="career-path" viewBox="0 0 360 160" aria-hidden="true">
              <circle cx="242" cy="81" r="67" fill="var(--lime)"/>
              <path fill="#8CC6A3" d="M0 160Q80 48 200 104T380 45V160Z"/>
              <path fill="#4B9678" d="M60 160Q165 128 222 80T370 60V160Z"/>
              <path fill="var(--forest)" d="M102 160Q220 147 287 98T370 84V160Z"/>
              <path d="M38 152C96 68 174 170 215 87S300 100 311 28" stroke="white" fill="none" strokeWidth="3" strokeDasharray="5 7" strokeLinecap="round"/>
              <path d="M311 35V4" stroke="var(--forest)" strokeWidth="3"/>
              <path fill="var(--forest)" d="M312 4l29 9-29 9Z"/>
            </svg>
          </section>
          <SearchPanel filters={filters} updateFilter={updateFilter} reload={reload}/>
        </div>

        <VacancyToolbar
          count={totalCount}
          status={status}
          filters={filters}
          updateFilter={updateFilter}
          resetFilters={resetFilters}
          view={view}
          setView={setView}
          preferenceName={preferenceName}
        />
        <VacancyResults vacancies={vacancies} status={status} view={view} reload={reload} page={page} setPage={setPage} hasNextPage={hasNextPage} needsResumeForPreferences={needsResumeForPreferences} toggleFavorite={toggleFavorite}/>
      </>}

      {tab === 'resume' && <ResumeTab/>}
    </main>
    <ProjectFooter/>
  </div>
}
