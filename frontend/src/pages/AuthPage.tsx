import { FormEvent, useState } from 'react'
import ProjectFooter from '../components/ProjectFooter'
import '../styles/auth-scale.css'

type Props = {
  mode: 'login' | 'register'
  nextPath?: string
}

function safeReturnPath(path: string | null | undefined) {
  return path?.startsWith('/') && !path.startsWith('//') ? path : '/'
}

export default function AuthPage({ mode: initialMode, nextPath }: Props) {
  const [mode, setMode] = useState(initialMode)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const returnTo = safeReturnPath(nextPath ?? new URLSearchParams(window.location.search).get('next'))

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setBusy(true)
    const data = Object.fromEntries(new FormData(event.currentTarget).entries())
    try {
      const response = await fetch(`/api/v1/auth/${mode}`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Не удалось выполнить запрос')
      window.location.assign(returnTo)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Проверьте подключение к серверу')
    } finally {
      setBusy(false)
    }
  }

  function switchMode() {
    const nextMode = mode === 'login' ? 'register' : 'login'
    setError('')
    setMode(nextMode)
    const query = returnTo === '/' ? '' : `?next=${encodeURIComponent(returnTo)}`
    window.history.pushState({}, '', `/${nextMode}${query}`)
  }

  return <main className="auth-page">
    <div className="auth-page-scale">
      <div className="auth-topline">
        <a className="auth-brand" href="/"><span className="brand-icon">J</span>jobly<span className="brand-dot">.</span></a>
      </div>
      <div className="auth-shell">
        <section className="auth-welcome">
          <div className="auth-glow"/>
          <div className="welcome-copy">
            <span className="welcome-mark">J</span>
            <p className="welcome-kicker">ТВОЯ КАРЬЕРА НАЧИНАЕТСЯ ЗДЕСЬ</p>
            <h1>{mode === 'login' ? 'Рады видеть вас снова' : 'Найдите работу мечты'}</h1>
            <p>Вакансии, развитие и новые возможности — всё в одном месте.</p>
            <div className="welcome-points">
              <span>✦ Подходящие вакансии</span>
              <span>✦ Удобный поиск карьеры</span>
            </div>
          </div>
        </section>
        <section className="auth-form-panel">
          <div className="auth-form-wrap">
            <p className="auth-eyebrow">JOBLY · КАРЬЕРНАЯ ПЛАТФОРМА</p>
            <h2>{mode === 'login' ? 'Вход в аккаунт' : 'Создать аккаунт'}</h2>
            <p className="auth-subtitle">
              {mode === 'login' ? 'Введите данные, чтобы продолжить' : 'Начните путь к работе, которая вам подходит'}
            </p>
            <form onSubmit={submit}>
              {mode === 'register' && <label>Ваше имя
                <input name="fullName" autoComplete="name" placeholder="Александр Иванов" required minLength={2} maxLength={255}/>
              </label>}
              <label>Email
                <input name="email" type="email" autoComplete="email" placeholder="you@example.com" required maxLength={255}/>
              </label>
              <label>Пароль
                <input
                  name="password"
                  type="password"
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  placeholder="Не менее 8 символов"
                  required
                  minLength={8}
                />
              </label>
              {error && <p className="auth-error" role="alert">{error}</p>}
              <button className="auth-submit" disabled={busy}>
                {busy ? 'Подождите…' : mode === 'login' ? 'Войти' : 'Зарегистрироваться'}<span>→</span>
              </button>
            </form>
            <p className="auth-switch">
              {mode === 'login' ? 'Ещё нет аккаунта?' : 'Уже зарегистрированы?'}
              {' '}<button type="button" onClick={switchMode}>{mode === 'login' ? 'Создать аккаунт' : 'Войти'}</button>
            </p>
          </div>
        </section>
      </div>
      <ProjectFooter/>
    </div>
  </main>
}
