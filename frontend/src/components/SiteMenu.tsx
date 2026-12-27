import { useLayoutEffect, useState } from 'react'

const sections = [
  { href: '/', icon: 'home', title: 'Работа' },
  { href: '/knowledge', icon: 'book', title: 'Знания' },
  { href: '/preparation', icon: 'check', title: 'Подготовка' },
  { href: '/faq', icon: 'help', title: 'FAQ' },
  { href: '/support', icon: 'heart', title: 'Помощь' },
]

function Icon({ name }: { name: string }) {
  const paths: Record<string, React.ReactNode> = {
    home: <><path d="m3 10 9-7 9 7"/><path d="M5 9v11h14V9M9 20v-6h6v6"/></>,
    book: <><path d="M4 4.5A2.5 2.5 0 0 1 6.5 2H20v18H6.5A2.5 2.5 0 0 0 4 22z"/><path d="M4 5v17M8 7h8M8 11h8M8 15h6"/></>,
    check: <><circle cx="12" cy="12" r="9"/><path d="m8 12 2.5 2.5L16 9"/></>,
    chart: <><path d="M4 20V10M10 20V4m6 16v-7m6 7H2"/></>,
    help: <><circle cx="12" cy="12" r="9"/><path d="M9.6 9a2.5 2.5 0 1 1 4.6 1.4c-.9 1.1-2.2 1.4-2.2 3.1M12 17h.01"/></>,
    flag: <><path d="M5 21V4m0 1c5-4 9 4 14 0v10c-5 4-9-4-14 0"/></>,
    heart: <path d="M20.8 8.7c0 5-8.8 11-8.8 11s-8.8-6-8.8-11a4.7 4.7 0 0 1 8.8-2.2 4.7 4.7 0 0 1 8.8 2.2Z"/>,
    collapse: <><path d="m14 7-5 5 5 5"/><path d="M4 4v16"/></>,
    expand: <><path d="M4 6h16M4 12h16M4 18h16"/></>,
  }
  return <svg className="drawer-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>
}

export default function SiteMenu() {
  const [expanded, setExpanded] = useState(() => window.localStorage.getItem('jobly-sidebar-expanded') !== 'false')
  const rawPath = window.location.pathname
  const currentPath = rawPath === '/problem' ? '/support' : rawPath

  useLayoutEffect(() => {
    document.documentElement.style.setProperty('--sidebar-width', expanded ? 'min(248px, 72vw)' : '76px')
    window.localStorage.setItem('jobly-sidebar-expanded', String(expanded))
  }, [expanded])

  const activeSection = ['/practice', '/tests'].includes(currentPath) ? '/preparation' : currentPath

  return <aside className={`site-sidebar${expanded ? ' is-expanded' : ' is-collapsed'}`} aria-label="Навигация сайта">
    <div className="sidebar-brand-row">
      <button type="button" className="sidebar-toggle" onClick={() => setExpanded((value) => !value)} aria-label={expanded ? 'Свернуть меню до иконок' : 'Развернуть меню с названиями'} aria-expanded={expanded} title={expanded ? 'Свернуть меню' : 'Развернуть меню'}><Icon name={expanded ? 'collapse' : 'expand'}/></button>
      <div className="sidebar-wordmark" aria-label="Jobly"><span className="sidebar-brand-name"><span className="sidebar-brand-initial">J</span><span className="sidebar-brand-rest">obly</span><span className="sidebar-brand-dot">.</span></span></div>
    </div>
    {expanded && <p className="sidebar-caption">ВАШЕ ПРОСТРАНСТВО</p>}
    <nav className="sidebar-nav">{sections.map((item) => <a key={item.href} aria-current={activeSection === item.href ? 'page' : undefined} className={activeSection === item.href ? 'drawer-link active' : 'drawer-link'} href={item.href} title={expanded ? undefined : item.title} aria-label={item.title}><span><Icon name={item.icon}/></span><span className="drawer-title">{item.title}</span></a>)}</nav>
    <div className="sidebar-bottom"><span className="status-dot"/><span className="sidebar-footer-text">Jobly · учебный проект</span></div>
  </aside>
}
