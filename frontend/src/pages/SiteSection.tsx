import ServiceLayout from '../components/ServiceLayout'
import FaqPage from './services/FaqPage'
import KnowledgePage from './services/KnowledgePage'
import PracticeHubPage from './services/PracticeHubPage'
import type { AuthUser } from '../types'

const sectionTitles: Record<string, string> = {
  '/knowledge': 'База знаний',
  '/preparation': 'Подготовка',
  '/practice': 'Подготовка',
  '/tests': 'Подготовка',
  '/faq': 'Помощь и поддержка',
  '/problem': 'Помощь и поддержка',
  '/support': 'Помощь и поддержка',
}

function getContent(path: string) {
  switch (path) {
    case '/knowledge': return <KnowledgePage/>
    case '/preparation': return <PracticeHubPage initialMode={new URLSearchParams(window.location.search).get('mode') === 'tests' ? 'simulation' : 'codewars'}/>
    case '/practice': return <PracticeHubPage/>
    case '/tests': return <PracticeHubPage initialMode="simulation"/>
    case '/faq':
    case '/support':
    case '/problem': return <FaqPage/>
    default: return null
  }
}

export default function SiteSection({ path, user }: { path: string; user: AuthUser }) {
  const title = sectionTitles[path] || 'Раздел'

  return <ServiceLayout title={title} user={user}>{getContent(path)}</ServiceLayout>
}
