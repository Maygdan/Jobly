import { useEffect, useState } from 'react'

const sections = [
  { href: '/', icon: '⌂', title: 'Главная' },
  { href: '/?tab=resume', icon: '▤', title: 'Моё резюме' },
  { href: '/?tab=preparation', icon: '✳', title: 'Подготовка' },
  { href: '/knowledge', icon: '▤', title: 'База знаний' },
  { href: '/tests', icon: '✓', title: 'Тестирование' },
  { href: '/analytics', icon: '▥', title: 'Аналитика' },
  { href: '/faq', icon: '?', title: 'FAQ' },
  { href: '/problem', icon: '⚑', title: 'Нашли проблему?' },
  { href: '/support', icon: '♡', title: 'Поддержка' },
]

export default function SiteMenu() {
  const [open, setOpen] = useState(false)
  const activeTab = new URLSearchParams(window.location.search).get('tab')
  const activeHref = window.location.pathname === '/' && activeTab
    ? `/?tab=${activeTab}`
    : window.location.pathname

  useEffect(() => {
    if (!open) return
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [open])

  return <>
    <button
      type="button"
      className="menu-trigger"
      aria-expanded={open}
      aria-controls="site-drawer"
      aria-label={open ? 'Закрыть меню' : 'Открыть меню'}
      onClick={() => setOpen(!open)}
    >
      <span>{open ? '×' : '☰'}</span>
      <span className="menu-trigger-label">Разделы</span>
    </button>
    {open && <div className="menu-scrim" onMouseDown={(event) => {
      if (event.target === event.currentTarget) setOpen(false)
    }}>
      <aside id="site-drawer" className="site-drawer" aria-label="Навигация сайта">
        <div className="drawer-top">
          <a className="brand" href="/">
            <span className="brand-icon">J</span>jobly<span className="brand-dot">.</span>
          </a>
          <button type="button" className="drawer-close" onClick={() => setOpen(false)} aria-label="Закрыть меню">×</button>
        </div>
        <p className="drawer-caption">ВАШЕ ПРОСТРАНСТВО</p>
        <nav>
          {sections.map((item) => <a
            key={item.href}
            className={activeHref === item.href ? 'drawer-link active' : 'drawer-link'}
            href={item.href}
            onClick={() => setOpen(false)}
          >
            <span>{item.icon}</span>{item.title}<b>›</b>
          </a>)}
        </nav>
        <div className="drawer-bottom"><span className="status-dot"/> Jobly · учебный проект</div>
      </aside>
    </div>}
  </>
}
