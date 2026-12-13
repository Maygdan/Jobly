import ServiceLayout from '../components/ServiceLayout'
import FaqPage from './services/FaqPage'
import FeedbackPage from './services/FeedbackPage'
import KnowledgePage from './services/KnowledgePage'
import TestsPage from './services/TestsPage'
import type { AuthUser } from '../types'

const sectionTitles: Record<string, string> = {
  '/knowledge': 'База знаний',
  '/tests': 'Симуляция',
  '/faq': 'FAQ',
  '/problem': 'Обратная связь',
  '/support': 'Обратная связь',
}

function getContent(path: string) {
  switch (path) {
    case '/knowledge': return <KnowledgePage/>
    case '/tests': return <TestsPage/>
    case '/faq': return <FaqPage/>
    case '/problem':
    case '/support': return <FeedbackPage path={path}/>
    default: return null
  }
}

export default function SiteSection({ path, user }: { path: string; user: AuthUser }) {
  const title = sectionTitles[path] || 'Раздел'

  return <ServiceLayout title={title} user={user}>{getContent(path)}</ServiceLayout>
}
