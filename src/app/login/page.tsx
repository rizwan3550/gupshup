'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { LogIn } from 'lucide-react'
import { useLanguage } from '@/lib/i18n/LanguageContext'

const LOGIN_URL = 'https://www.dhabpari.com/api/portal/login'
const PORTAL_URL = 'https://www.dhabpari.com/portal/login'

export default function LoginPage() {
  const router = useRouter()
  const { t } = useLanguage()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!username.trim() || !password) return
    setLoading(true)
    setError(null)
    try {
      // Calls dhab-pari's own portal login route directly (not a page
      // navigation) so its Set-Cookie response — domain=.dhabpari.com — is
      // stored in THIS app's own cookie jar. That's the real session,
      // exactly as if logging in on the portal itself; nothing GupShup-
      // specific is created or duplicated.
      const res = await fetch(LOGIN_URL, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: username.trim(), password }),
      })
      const data = await res.json()
      if (!res.ok) {
        setError(data.error ?? t('login.genericFailed'))
        return
      }
      router.replace('/')
      router.refresh()
    } catch {
      setError(t('login.networkError'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-6 gap-6">
      <div className="text-center">
        <h1 className="text-2xl font-bold text-gs-text mb-1">{t('home.title')}</h1>
        <p className="text-gs-text-muted text-[14px]">{t('login.subtitle')}</p>
      </div>

      <form onSubmit={submit} className="w-full max-w-xs flex flex-col gap-3">
        <input
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          placeholder={t('login.username')}
          autoCapitalize="none"
          autoCorrect="off"
          className="bg-gs-surface-2 text-gs-text border border-gs-border rounded-xl px-4 py-2.5 text-[14px] outline-none focus:border-gs-primary"
        />
        <input
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          type="password"
          placeholder={t('login.password')}
          className="bg-gs-surface-2 text-gs-text border border-gs-border rounded-xl px-4 py-2.5 text-[14px] outline-none focus:border-gs-primary"
        />
        {error && <p className="text-red-600 text-[12.5px]">{error}</p>}
        <button
          type="submit"
          disabled={loading || !username.trim() || !password}
          className="flex items-center justify-center gap-2 bg-gs-primary text-white rounded-xl px-5 py-2.5 font-semibold disabled:opacity-50 cursor-pointer"
        >
          <LogIn size={16} /> {loading ? t('login.loggingIn') : t('common.logIn')}
        </button>
      </form>

      <a href={PORTAL_URL} target="_blank" rel="noreferrer" className="text-[12.5px] text-gs-text-muted underline">
        {t('login.forgotLink')}
      </a>
    </div>
  )
}
