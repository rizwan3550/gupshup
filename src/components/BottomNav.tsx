'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { MessageCircle, UsersRound, Settings } from 'lucide-react'

const TABS = [
  { href: '/', label: 'Chats', icon: MessageCircle },
  { href: '/community', label: 'Community', icon: UsersRound },
  { href: '/settings', label: 'Settings', icon: Settings },
]

export function BottomNav() {
  const pathname = usePathname()
  return (
    <div className="fixed bottom-0 left-0 right-0 bg-gs-surface border-t border-gs-border flex items-stretch z-50 pb-[env(safe-area-inset-bottom,0px)]">
      <div className="max-w-md mx-auto w-full flex items-stretch">
        {TABS.map(({ href, label, icon: Icon }) => {
          const active = pathname === href
          return (
            <Link
              key={href}
              href={href}
              className={`flex-1 flex flex-col items-center justify-center gap-0.5 py-2.5 ${active ? 'text-gs-primary' : 'text-gs-text-muted'}`}
            >
              <Icon size={22} />
              <span className="text-[11px] font-sans">{label}</span>
            </Link>
          )
        })}
      </div>
    </div>
  )
}
