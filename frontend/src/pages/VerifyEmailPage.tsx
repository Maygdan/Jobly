import { useState } from 'react'
import ProjectFooter from '../components/ProjectFooter'
import '../styles/auth-scale.css'

export default function VerifyEmailPage() {
  const [message,setMessage]=useState('Подтвердите адрес, чтобы завершить создание аккаунта Jobly.')
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  const token=new URLSearchParams(window.location.hash.slice(1)).get('token')||''
  async function confirm(){setBusy(true);setError('');try{const response=await fetch('/api/v1/auth/email/confirm',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token})});const result=await response.json();if(!response.ok)throw new Error(result.error||'Не удалось подтвердить email');setMessage('Email подтверждён. Теперь можно войти в Jobly.');history.replaceState(null,'','/verify-email');}catch(reason){setError(reason instanceof Error?reason.message:'Проверьте соединение с сервером')}finally{setBusy(false)}}
  return <main className="auth-page"><div className="auth-page-scale"><div className="auth-topline"><a className="auth-brand" href="/login"><span className="brand-icon">J</span>jobly<span className="brand-dot">.</span></a></div><div className="auth-shell reset-shell"><section className="auth-welcome"><div className="auth-glow"/><div className="welcome-copy"><span className="welcome-mark">J</span><p className="welcome-kicker">ОДИН ШАГ ДО ВХОДА</p><h1>Проверьте почту</h1><p>Письмо подтверждения поможет защитить ваш аккаунт.</p></div></section><section className="auth-form-panel"><div className="auth-form-wrap"><p className="auth-eyebrow">ПОДТВЕРЖДЕНИЕ EMAIL</p><h2>{message.startsWith('Email подтверждён')?'Готово':'Подтвердите адрес'}</h2><p className="auth-subtitle">{message}</p>{error&&<p className="auth-error" role="alert">{error}</p>}{message.startsWith('Email подтверждён')?<a className="auth-submit auth-confirm-link" href="/login">Перейти ко входу →</a>:<button className="auth-submit" onClick={()=>void confirm()} disabled={busy||!token}>{busy?'Проверяем…':'Подтвердить email'}<span>→</span></button>}</div></section></div><ProjectFooter/></div></main>
}
