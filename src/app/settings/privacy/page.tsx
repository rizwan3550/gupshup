'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { ArrowLeft, ChevronRight, Ban } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { useMyIdentity } from '@/hooks/useMyIdentity'
import { LoadingDots } from '@/components/LoadingDots'

export default function PrivacySettingsPage() {
  const supabase = createClient()
  const { loading: userLoading, loggedIn } = useMyIdentity()
  const [blockedCount, setBlockedCount] = useState<number | null>(null)

  useEffect(() => {
    if (userLoading || !loggedIn) return
    supabase.rpc('list_my_blocked_people').then(({ data }) => setBlockedCount((data ?? []).length))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userLoading, loggedIn])

  if (userLoading) return <div className="min-h-screen flex items-center justify-center"><LoadingDots /></div>
  if (!loggedIn) return <div className="min-h-screen flex items-center justify-center text-gs-text-muted px-6 text-center">You need an account to view this.</div>

  return (
    <div className="min-h-screen max-w-md mx-auto flex flex-col h-screen">
      <div className="flex items-center gap-3 px-5 pt-5 pb-3 shrink-0">
        <Link href="/settings" className="text-gs-text-muted hover:text-gs-text"><ArrowLeft size={20} /></Link>
        <h1 className="text-xl font-bold text-gs-text">Privacy</h1>
      </div>

      <div className="flex-1 overflow-y-auto pb-20">
        <div className="border-t border-gs-border">
          <Link href="/settings/privacy/blocked" className="w-full flex items-center gap-3 px-5 py-3.5 hover:bg-gs-surface-2 cursor-pointer text-left">
            <Ban size={19} className="text-gs-text-muted" />
            <span className="flex-1 text-[14px] font-sans text-gs-text">Blocked accounts</span>
            <span className="text-[13px] font-sans text-gs-text-muted">{blockedCount ?? ''}</span>
            <ChevronRight size={18} className="text-gs-text-muted shrink-0" />
          </Link>
        </div>
      </div>
    </div>
  )
}
