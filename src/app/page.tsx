'use client'
import Link from 'next/link'
import { MessageCircle, MessageSquareText, Users, UsersRound, LogIn, Contact } from 'lucide-react'
import { useMyIdentity } from '@/hooks/useMyIdentity'
import { LoadingDots } from '@/components/LoadingDots'
import { Avatar } from '@/components/Avatar'
import { DownloadAppBanner } from '@/components/DownloadAppBanner'

export default function HomePage() {
  const { loading, loggedIn, portalUserId, committeeAdminId, myName, myAvatarUrl } = useMyIdentity()

  if (loading) {
    return <div className="min-h-screen flex items-center justify-center"><LoadingDots /></div>
  }

  if (!loggedIn) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center px-6 text-center gap-4">
        <h1 className="text-2xl font-bold text-gs-primary-dark">GupShup</h1>
        <p className="text-slate-500 max-w-xs">
          Already logged into the Dhab Pari portal in this same browser? Refresh this page. Otherwise, log in below.
        </p>
        <Link href="/login" className="flex items-center gap-2 bg-gs-primary text-white px-5 py-2.5 rounded-xl font-semibold">
          <LogIn size={16} /> Log in
        </Link>
      </div>
    )
  }

  return (
    <div className="min-h-screen max-w-md mx-auto px-5 py-10">
      <div className="flex items-center justify-between mb-1">
        <h1 className="text-2xl font-bold text-gs-primary-dark">GupShup</h1>
        {(portalUserId || committeeAdminId) && (
          <Link href="/profile" title="My Profile">
            <Avatar url={myAvatarUrl} name={myName} size={38} />
          </Link>
        )}
      </div>
      <p className="text-slate-500 text-[14px] mb-4">Dhab Pari community chat</p>

      <DownloadAppBanner />

      <div className="flex flex-col gap-3">
        {(portalUserId || committeeAdminId) && (
          <Link href="/chats/dm" className="flex items-center gap-3 bg-white border border-slate-200 rounded-2xl p-4 hover:border-gs-primary transition-all">
            <div className="w-11 h-11 rounded-full bg-gs-primary/10 flex items-center justify-center shrink-0">
              <MessageSquareText size={20} className="text-gs-primary" />
            </div>
            <div>
              <p className="font-semibold text-slate-800">Messages</p>
              <p className="text-[13px] text-slate-500">Direct chats with people in your village</p>
            </div>
          </Link>
        )}

        {(portalUserId || committeeAdminId) && (
          <Link href="/contacts" className="flex items-center gap-3 bg-white border border-slate-200 rounded-2xl p-4 hover:border-gs-primary transition-all">
            <div className="w-11 h-11 rounded-full bg-gs-primary/10 flex items-center justify-center shrink-0">
              <Contact size={20} className="text-gs-primary" />
            </div>
            <div>
              <p className="font-semibold text-slate-800">Contacts</p>
              <p className="text-[13px] text-slate-500">See who from your phone is on GupShup</p>
            </div>
          </Link>
        )}

        {(portalUserId || committeeAdminId) && (
          <Link href="/chats/groups" className="flex items-center gap-3 bg-white border border-slate-200 rounded-2xl p-4 hover:border-gs-primary transition-all">
            <div className="w-11 h-11 rounded-full bg-gs-primary/10 flex items-center justify-center shrink-0">
              <UsersRound size={20} className="text-gs-primary" />
            </div>
            <div>
              <p className="font-semibold text-slate-800">Groups</p>
              <p className="text-[13px] text-slate-500">Start or join a group with people you choose</p>
            </div>
          </Link>
        )}

        {portalUserId && (
          <Link href="/chats/village" className="flex items-center gap-3 bg-white border border-slate-200 rounded-2xl p-4 hover:border-gs-primary transition-all">
            <div className="w-11 h-11 rounded-full bg-gs-primary/10 flex items-center justify-center shrink-0">
              <MessageCircle size={20} className="text-gs-primary" />
            </div>
            <div>
              <p className="font-semibold text-slate-800">Village Chat</p>
              <p className="text-[13px] text-slate-500">Everyone in the village</p>
            </div>
          </Link>
        )}

        {committeeAdminId && (
          <Link href="/chats/committee" className="flex items-center gap-3 bg-white border border-slate-200 rounded-2xl p-4 hover:border-gs-primary transition-all">
            <div className="w-11 h-11 rounded-full bg-gs-primary/10 flex items-center justify-center shrink-0">
              <Users size={20} className="text-gs-primary" />
            </div>
            <div>
              <p className="font-semibold text-slate-800">Committee Chat</p>
              <p className="text-[13px] text-slate-500">Committee members only</p>
            </div>
          </Link>
        )}

        {!portalUserId && !committeeAdminId && (
          <p className="text-slate-500 text-[14px] text-center py-10">No chats available for this account yet.</p>
        )}
      </div>
    </div>
  )
}
