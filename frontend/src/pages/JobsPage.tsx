import AccountActions from '../components/AccountActions'
import SiteMenu from '../components/SiteMenu'
import ProjectFooter from '../components/ProjectFooter'
import SearchPanel from '../features/jobs/components/SearchPanel'
import VacancyResults from '../features/jobs/components/VacancyResults'
import VacancyToolbar from '../features/jobs/components/VacancyToolbar'
import { useVacancies } from '../features/jobs/useVacancies'
import PreparationTab from '../features/workspace/PreparationTab'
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
    reload,
  } = useVacancies()

  return <div className="jobs-page">
    <header className="jobs-header">
      <SiteMenu/>
      <AccountActions user={user}/>
    </header>

    <main className="jobs-main">
      <WorkspaceTabs activeTab={tab}/>

      {tab === 'vacancies' && <>
        <section className="jobs-hero">
          <div>
            <p className="jobs-eyebrow">JOBLY · РАБОТА И СТАЖИРОВКИ В IT</p>
            <h1>Найдите свою<br/>следующую возможность.</h1>
            <p>Подходящие вакансии и стажировки — спокойно и без лишнего шума.</p>
          </div>
        </section>

        <SearchPanel filters={filters} updateFilter={updateFilter} reload={reload}/>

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
        <VacancyResults vacancies={vacancies} status={status} view={view} reload={reload} page={page} setPage={setPage} hasNextPage={hasNextPage} toggleFavorite={toggleFavorite}/>
      </>}

      {tab === 'resume' && <ResumeTab/>}
      {tab === 'preparation' && <PreparationTab/>}
    </main>
    <ProjectFooter/>
  </div>
}
