import { FormEvent, useEffect, useState } from 'react'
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
  const [forgot, setForgot] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [canResendVerification, setCanResendVerification] = useState(false)
  const [notice, setNotice] = useState('')
  const [providers, setProviders] = useState<Record<string, boolean>>({})
  const returnTo = safeReturnPath(nextPath ?? new URLSearchParams(window.location.search).get('next'))

  useEffect(() => {
    const query = new URLSearchParams(window.location.search)
    if (query.get('verified') === '1') setNotice('Email подтверждён. Теперь можно войти.')
    if (query.get('email_error') === 'link') setError('Ссылка подтверждения недействительна или устарела. Запросите новую ссылку.')
    if (query.get('oauth_error')) setError(query.get('oauth_error') || 'Не удалось войти через провайдера')
    fetch('/api/v1/auth/providers').then((response) => response.ok ? response.json() as Promise<Record<string, boolean>> : {}).then(setProviders).catch(() => setProviders({}))
  }, [])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setNotice('')
    setBusy(true)
    const data = Object.fromEntries(new FormData(event.currentTarget).entries())
    try {
      if (forgot) {
        const response = await fetch('/api/v1/auth/password/reset/request', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) })
        if (!response.ok) throw new Error('Не удалось отправить запрос')
        setNotice('Если аккаунт существует, письмо со ссылкой для восстановления уже отправлено.')
        return
      }
      const response = await fetch(`/api/v1/auth/${mode}`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      })
      const result = await response.json()
      if (!response.ok) { if (response.status === 403 && mode === 'login') setCanResendVerification(true); throw new Error(result.error || 'Не удалось выполнить запрос') }
      if (result.verificationRequired) { setNotice('Аккаунт создан. Проверьте почту и подтвердите адрес по ссылке из письма.'); return }
      window.location.assign(returnTo)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Проверьте подключение к серверу')
    } finally {
      setBusy(false)
    }
  }

  async function resendVerification() {
    const form = document.querySelector<HTMLFormElement>('.auth-form-wrap form')
    const email = String(new FormData(form || undefined).get('email') || '')
    if (!email) return
    setBusy(true); setError(''); setNotice('')
    try {
      const response = await fetch('/api/v1/auth/email/verification/resend', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email }) })
      if (!response.ok) throw new Error('Не удалось отправить письмо')
      setNotice('Если для этого адреса нужно подтверждение, письмо отправлено.')
      setCanResendVerification(false)
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Проверьте соединение') }
    finally { setBusy(false) }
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
            <h2>{forgot ? 'Восстановить пароль' : mode === 'login' ? 'Вход в аккаунт' : 'Создать аккаунт'}</h2>
            <p className="auth-subtitle">
              {forgot ? 'Укажите email, и мы отправим ссылку для смены пароля.' : mode === 'login' ? 'Введите данные, чтобы продолжить' : 'Начните путь к работе, которая вам подходит'}
            </p>
            <form onSubmit={submit}>
              {!forgot && mode === 'register' && <label>Ваше имя
                <input name="fullName" autoComplete="name" placeholder="Александр Иванов" required minLength={2} maxLength={255}/>
              </label>}
              <label>Email
                <input name="email" type="email" autoComplete="email" placeholder="you@example.com" required maxLength={255}/>
              </label>
              {!forgot && <label>Пароль
                <span className="auth-password-control"><input
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    placeholder="Не менее 8 символов"
                    required
                    minLength={8}
                  /><button type="button" className="auth-password-toggle" aria-label={showPassword ? 'Скрыть пароль' : 'Показать пароль'} aria-pressed={showPassword} onClick={() => setShowPassword((value) => !value)}>{showPassword ? 'Скрыть' : 'Показать'}</button></span>
              </label>}
              {error && <p className="auth-error" role="alert">{error}</p>}
              {notice && <p className="auth-notice" role="status">{notice}</p>}
              {canResendVerification && !forgot && <button className="auth-forgot" type="button" disabled={busy} onClick={() => void resendVerification()}>Отправить письмо подтверждения ещё раз</button>}
              <button className="auth-submit" disabled={busy}>
                {busy ? 'Подождите…' : forgot ? 'Отправить ссылку' : mode === 'login' ? 'Войти' : 'Зарегистрироваться'}<span>→</span>
              </button>
            </form>
            {mode === 'login' && !forgot && <button className="auth-forgot" type="button" onClick={() => { setForgot(true); setError(''); setNotice('') }}>Забыли пароль?</button>}
            {!forgot && Object.values(providers).some(Boolean) && <div className="auth-providers"><span>или войдите через</span><div>{providers.yandex && <a href={`/api/v1/auth/oauth/yandex/start?next=${encodeURIComponent(returnTo)}`}>Яндекс</a>}{providers.vk && <a href={`/api/v1/auth/oauth/vk/start?next=${encodeURIComponent(returnTo)}`}>VK ID</a>}{providers.telegram && <a href={`/api/v1/auth/oauth/telegram/start?next=${encodeURIComponent(returnTo)}`}>Telegram</a>}</div></div>}
            <p className="auth-switch">
              {forgot ? 'Вспомнили пароль?' : mode === 'login' ? 'Ещё нет аккаунта?' : 'Уже зарегистрированы?'}
              {' '}<button type="button" onClick={() => { if (forgot) { setForgot(false); setNotice('') } else switchMode() }}>{forgot ? 'Войти' : mode === 'login' ? 'Создать аккаунт' : 'Войти'}</button>
            </p>
          </div>
        </section>
      </div>
      <ProjectFooter/>
    </div>
  </main>
}
