'use client'
import { useEffect, useState } from 'react'
import { ShoppingCart, Bus, Package, ExternalLink } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { useLanguage } from '@/lib/i18n/LanguageContext'
import type { TranslationKey } from '@/lib/i18n/translations'

interface CardData {
  card_type: 'shop_order' | 'ride_booking' | 'manual_ride_booking' | 'route_luggage_booking'
  status: string
  title: string
  subtitle: string
  amount_pkr: number | null
  portal_link: string | null
}

const CARD_ICON = { shop_order: ShoppingCart, ride_booking: Bus, manual_ride_booking: Bus, route_luggage_booking: Package }

const STATUS_KEY: Record<string, TranslationKey> = {
  announced: 'card.statusPending', pending: 'card.statusPending', booked: 'card.statusPending',
  confirmed: 'card.statusConfirmed', accepted: 'card.statusConfirmed', preparing: 'card.statusConfirmed', loaded: 'card.statusConfirmed', in_transit: 'card.statusConfirmed', out_for_delivery: 'card.statusConfirmed',
  delivered: 'card.statusDelivered',
  rejected: 'card.statusCancelled', cancelled: 'card.statusCancelled', no_show: 'card.statusCancelled',
}
const STATUS_COLOR: Record<string, string> = {
  announced: 'text-amber-600', pending: 'text-amber-600', booked: 'text-amber-600',
  confirmed: 'text-emerald-600', accepted: 'text-emerald-600', preparing: 'text-emerald-600', loaded: 'text-emerald-600', in_transit: 'text-emerald-600', out_for_delivery: 'text-emerald-600',
  delivered: 'text-emerald-600',
  rejected: 'text-red-500', cancelled: 'text-red-500', no_show: 'text-red-500',
}

export function MessageCard({ messageId, fallback }: { messageId: string; fallback: string }) {
  const supabase = createClient()
  const { t } = useLanguage()
  const [card, setCard] = useState<CardData | null | undefined>(undefined)

  useEffect(() => {
    supabase.rpc('get_message_card', { p_message_id: messageId }).then(({ data }) => {
      const row = (data as CardData[] | null)?.[0]
      setCard(row ?? null)
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messageId])

  if (card === null) return <p className="font-sans text-[14.5px]">{fallback}</p>
  if (card === undefined) return <p className="font-sans text-[14.5px] opacity-60">{fallback}</p>

  const Icon = CARD_ICON[card.card_type]
  const statusKey = STATUS_KEY[card.status] ?? 'card.statusPending'
  const statusColor = STATUS_COLOR[card.status] ?? 'text-amber-600'

  return (
    <div className="min-w-[210px]">
      <div className="flex items-center gap-2 mb-1.5">
        <Icon size={17} />
        <span className="font-sans text-[14.5px] font-semibold">{card.title}</span>
      </div>
      <p className="font-sans text-[13px] opacity-80">{card.subtitle}</p>
      <div className="flex items-center justify-between mt-1.5">
        {card.amount_pkr !== null && <span className="font-sans text-[13.5px] font-semibold">Rs {Number(card.amount_pkr).toLocaleString()}</span>}
        <span className={`font-sans text-[12px] font-medium ${statusColor}`}>{t(statusKey)}</span>
      </div>
      {card.portal_link && (
        <a href={card.portal_link} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()}
          className="flex items-center gap-1.5 justify-center mt-2 bg-black/10 rounded-lg py-1.5 font-sans text-[12.5px] font-semibold">
          <ExternalLink size={13} /> {t('card.viewInPortal')}
        </a>
      )}
    </div>
  )
}
