import { useState } from 'react'
import type { AuthUser } from '../types'

export default function AccountActions({ user }: { user: AuthUser }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function logout() {
    setBusy(true)
    setError('')
    try {
      const response = await fetch('/api/v1/auth/logout', {
        method: 'POST',
        credentials: 'same-origin',
      })
      if (!response.ok) throw new Error('Не удалось завершить сеанс')
      window.location.assign('/login')
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Проверьте подключение к серверу')
    } finally {
      setBusy(false)
    }
  }

  return <div className="account-actions">
    <span className="account-name">{user.fullName || user.email}</span>
    <button type="button" onClick={logout} disabled={busy}>{busy ? 'Выходим…' : 'Выйти'}</button>
    {error && <span className="account-error" role="alert">{error}</span>}
  </div>
}
