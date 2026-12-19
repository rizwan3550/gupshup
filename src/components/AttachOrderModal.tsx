'use client'
import { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { useLanguage } from '@/lib/i18n/LanguageContext'
import { toast } from 'sonner'
import { friendlyError } from '@/lib/errors'

interface OrderOption { id: string; shop_name: string; status: string; total_amount_pkr: number | null; created_at: string }

export function AttachOrderModal({ groupId, onClose, onSent }: { groupId: string; onClose: () => void; onSent: () => void }) {
  const supabase = createClient()
  const { t } = useLanguage()
  const [orders, setOrders] = useState<OrderOption[] | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    supabase.rpc('list_my_shop_orders_for_card').then(({ data }) => setOrders((data ?? []) as OrderOption[]))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const attach = async (orderId: string) => {
    setBusy(true)
    try {
      const { error } = await supabase.rpc('post_card_message', { p_group_id: groupId, p_card_type: 'shop_order', p_record_id: orderId })
      if (error) throw error
      onSent()
      onClose()
    } catch (e) {
      toast.error(friendlyError(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="fixed inset-0 bg-black/50 z-[100] flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-gs-surface rounded-lg p-5 w-full max-w-sm shadow-xl max-h-[75vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-sans text-[14px] font-bold text-gs-text">{t('card.attachOrderTitle')}</h3>
          <button onClick={onClose} className="cursor-pointer text-gs-text-muted hover:text-gs-text"><X size={18} /></button>
        </div>
        {orders === null ? (
          <p className="font-sans text-[13px] text-gs-text-muted">{t('common.loading')}</p>
        ) : orders.length === 0 ? (
          <p className="font-sans text-[13px] text-gs-text-muted">{t('card.noOrdersHint')}</p>
        ) : (
          <div className="space-y-1.5">
            {orders.map((o) => (
              <button key={o.id} onClick={() => attach(o.id)} disabled={busy} className="w-full flex items-center justify-between gap-2 text-start px-3 py-2.5 rounded-lg hover:bg-gs-surface-2 disabled:opacity-40 cursor-pointer">
                <span className="font-sans text-[13.5px] text-gs-text">{o.shop_name}</span>
                <span className="font-sans text-[12px] text-gs-text-muted shrink-0">{o.total_amount_pkr !== null ? `Rs ${Number(o.total_amount_pkr).toLocaleString()}` : ''} · {o.status}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
