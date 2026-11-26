import type { WorkspaceTab } from '../../types'

const tabs: Array<{ id: WorkspaceTab; href: string; label: string }> = [
  { id: 'vacancies', href: '/', label: 'Вакансии' },
  { id: 'resume', href: '/?tab=resume', label: 'Моё резюме' },
  { id: 'preparation', href: '/?tab=preparation', label: 'Подготовка' },
]

export default function WorkspaceTabs({ activeTab }: { activeTab: WorkspaceTab }) {
  return <nav className="workspace-tabs" aria-label="Рабочее пространство">
    {tabs.map((tab) => <a
      key={tab.id}
      href={tab.href}
      className={activeTab === tab.id ? 'active' : ''}
      aria-current={activeTab === tab.id ? 'page' : undefined}
    >
      {tab.label}
    </a>)}
  </nav>
}
