import { useEffect, useState } from 'react'
import AccessStatus from './components/AccessStatus'
import JobsPage from './pages/JobsPage'
import AuthPage from './pages/AuthPage'
import ResetPasswordPage from './pages/ResetPasswordPage'
import VerifyEmailPage from './pages/VerifyEmailPage'
import SiteSection from './pages/SiteSection'
import type { AuthUser, WorkspaceTab } from './types'

type AuthState =
  | { status: 'checking' }
  | { status: 'denied' }
  | { status: 'error' }
  | { status: 'allowed'; user: AuthUser }

const servicePaths = new Set(['/knowledge', '/preparation', '/practice', '/tests', '/faq', '/problem', '/support'])

function getWorkspaceTab(path: string | null): WorkspaceTab {
  return path === 'resume' ? 'resume' : 'vacancies'
}

export default function App() {
  const pathname = window.location.pathname
  const requestedPath = `${pathname}${window.location.search}`
  const isAuthPage = pathname === '/login' || pathname === '/register' || pathname === '/reset-password' || pathname === '/verify-email'
  const tab = getWorkspaceTab(new URLSearchParams(window.location.search).get('tab'))
  const requiresAuth = !isAuthPage
  const [auth, setAuth] = useState<AuthState>({ status: 'checking' })

  useEffect(() => {
    if (!requiresAuth) return

    const controller = new AbortController()
    setAuth({ status: 'checking' })
    fetch('/api/v1/auth/me', { credentials: 'same-origin', signal: controller.signal })
      .then((response) => {
        if (response.status === 401) {
          setAuth({ status: 'denied' })
          return
        }
        if (!response.ok) throw new Error('Не удалось проверить авторизацию')
        return response.json() as Promise<AuthUser>
      })
      .then((user) => {
        if (user) setAuth({ status: 'allowed', user })
      })
      .catch((error: Error) => {
        if (error.name !== 'AbortError') setAuth({ status: 'error' })
      })
    return () => controller.abort()
  }, [requiresAuth, requestedPath])

  useEffect(() => {
    if (auth.status !== 'denied') return
    const next = encodeURIComponent(requestedPath)
    window.history.replaceState({}, '', `/login?next=${next}`)
  }, [auth.status, requestedPath])

  if (pathname === '/reset-password') return <ResetPasswordPage/>
  if (pathname === '/verify-email') return <VerifyEmailPage/>
  if (isAuthPage) return <AuthPage mode={pathname === '/register' ? 'register' : 'login'}/>
  if (auth.status === 'checking') {
    return <main className="access-status" role="status"><p>Проверяем вход…</p></main>
  }
  if (auth.status === 'denied') return <AuthPage mode="login" nextPath={requestedPath}/>
  if (auth.status === 'error') return <AccessStatus retry={() => window.location.reload()}/>
  if (pathname === '/tests' || pathname === '/practice') {
    window.history.replaceState({}, '', pathname === '/tests' ? '/preparation?mode=tests' : '/preparation')
    return <SiteSection path="/preparation" user={auth.user}/>
  }
  if (pathname === '/' && new URLSearchParams(window.location.search).get('tab') === 'preparation') {
    window.history.replaceState({}, '', '/preparation')
    return <SiteSection path="/preparation" user={auth.user}/>
  }
  if (servicePaths.has(pathname)) {
    return <SiteSection path={pathname} user={auth.user}/>
  }
  return <JobsPage tab={tab} user={auth.user}/>
}
