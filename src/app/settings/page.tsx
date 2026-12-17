'use client'
import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { ChevronRight, LogOut, Share2, Info, Bell, Lock, HardDrive } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { useMyIdentity } from '@/hooks/useMyIdentity'
import { LoadingDots } from '@/components/LoadingDots'
import { Avatar } from '@/components/Avatar'
import { BottomNav } from '@/components/BottomNav'

const APP_VERSION = '1.8'

export default function SettingsPage() {
  const supabase = createClient()
  const router = useRouter()
  const { loading, loggedIn, myName, myAvatarUrl } = useMyIdentity()
  const [loggingOut, setLoggingOut] = useState(false)

  const invite = () => {
    const text = "Join me on GupShup — our village's own chat app: https://gupshup.dhabpari.com"
    window.location.href = `sms:?body=${encodeURIComponent(text)}`
  }

  const logOut = async () => {
    if (loggingOut || !confirm('Log out of GupShup?')) return
    setLoggingOut(true)
    await supabase.auth.signOut()
    router.push('/login')
  }

  if (loading) return <div className="min-h-screen flex items-center justify-center"><LoadingDots /></div>
  if (!loggedIn) return <div className="min-h-screen flex items-center justify-center text-gs-text-muted px-6 text-center">You need an account to use GupShup.</div>

  return (
    <div className="min-h-screen max-w-md mx-auto flex flex-col h-screen">
      <div className="px-5 pt-5 pb-3 shrink-0">
        <h1 className="text-xl font-bold text-gs-text">Settings</h1>
      </div>

      <div className="flex-1 overflow-y-auto pb-20">
        <Link href="/profile" className="flex items-center gap-3 px-5 py-4 hover:bg-gs-surface-2 transition-colors">
          <Avatar url={myAvatarUrl} name={myName} size={54} />
          <div className="flex-1 min-w-0">
            <p className="font-semibold text-gs-text truncate">{myName ?? 'You'}</p>
            <p className="text-[12.5px] text-gs-text-muted">Tap to edit your photo and profile</p>
          </div>
          <ChevronRight size={18} className="text-gs-text-muted shrink-0" />
        </Link>

        <div className="border-t border-gs-border mt-2">
          <Link href="/settings/notifications" className="w-full flex items-center gap-3 px-5 py-3.5 hover:bg-gs-surface-2 cursor-pointer text-left">
            <Bell size={19} className="text-gs-text-muted" />
            <span className="flex-1 text-[14px] font-sans text-gs-text">Notifications</span>
            <ChevronRight size={18} className="text-gs-text-muted shrink-0" />
          </Link>
          <Link href="/settings/privacy" className="w-full flex items-center gap-3 px-5 py-3.5 hover:bg-gs-surface-2 cursor-pointer text-left">
            <Lock size={19} className="text-gs-text-muted" />
            <span className="flex-1 text-[14px] font-sans text-gs-text">Privacy</span>
            <ChevronRight size={18} className="text-gs-text-muted shrink-0" />
          </Link>
          <Link href="/settings/storage" className="w-full flex items-center gap-3 px-5 py-3.5 hover:bg-gs-surface-2 cursor-pointer text-left">
            <HardDrive size={19} className="text-gs-text-muted" />
            <span className="flex-1 text-[14px] font-sans text-gs-text">Storage and data</span>
            <ChevronRight size={18} className="text-gs-text-muted shrink-0" />
          </Link>
        </div>

        <div className="border-t border-gs-border mt-2">
          <button onClick={invite} className="w-full flex items-center gap-3 px-5 py-3.5 hover:bg-gs-surface-2 cursor-pointer text-left">
            <Share2 size={19} className="text-gs-text-muted" />
            <span className="text-[14px] font-sans text-gs-text">Invite a friend</span>
          </button>
          <button className="w-full flex items-center justify-between gap-3 px-5 py-3.5 cursor-default text-left">
            <span className="flex items-center gap-3">
              <Info size={19} className="text-gs-text-muted" />
              <span className="text-[14px] font-sans text-gs-text">About</span>
            </span>
            <span className="text-[12.5px] text-gs-text-muted">v{APP_VERSION}</span>
          </button>
        </div>

        <div className="border-t border-gs-border mt-2">
          <button
            onClick={logOut}
            disabled={loggingOut}
            className="w-full flex items-center gap-3 px-5 py-3.5 hover:bg-gs-surface-2 cursor-pointer text-left disabled:opacity-50"
          >
            <LogOut size={19} className="text-red-500" />
            <span className="text-[14px] font-sans text-red-500">{loggingOut ? 'Logging out…' : 'Log out'}</span>
          </button>
        </div>
      </div>

      <BottomNav />
    </div>
  )
}
