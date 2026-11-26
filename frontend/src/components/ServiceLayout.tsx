import type { ReactNode } from 'react'
import AccountActions from './AccountActions'
import ProjectFooter from './ProjectFooter'
import SiteMenu from './SiteMenu'
import type { AuthUser } from '../types'

type Props = {
  title: string
  user: AuthUser
  children: ReactNode
}

export default function ServiceLayout({ title, user, children }: Props) {
  return <div className="service-page">
    <header className="service-header">
      <SiteMenu/>
      <a className="brand" href="/"><span className="brand-icon">J</span>jobly<span className="brand-dot">.</span></a>
      <span className="service-breadcrumb">/ {title}</span>
      <AccountActions user={user}/>
    </header>
    <main className="service-main">{children}</main>
    <ProjectFooter/>
  </div>
}
