'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Store } from 'lucide-react'
import { BackIcon } from '@/components/BackIcon'
import { LoadingDots } from '@/components/LoadingDots'
import { createClient } from '@/lib/supabase/client'
import { useMyIdentity } from '@/hooks/useMyIdentity'
import { useLanguage } from '@/lib/i18n/LanguageContext'
import { toast } from 'sonner'
import { friendlyError } from '@/lib/errors'

interface Shop { id: string; name: string }
interface MyBusinessProfile { id: string; shop_id: string; shop_name: string; display_name: string; away_message: string | null }

export default function BusinessSettingsPage() {
  const supabase = createClient()
  const { t } = useLanguage()
  const { loading, loggedIn, portalUserId } = useMyIdentity()
  const [planActive, setPlanActive] = useState<boolean | null>(null)
  const [shops, setShops] = useState<Shop[]>([])
  const [profiles, setProfiles] = useState<MyBusinessProfile[]>([])
  const [busy, setBusy] = useState(false)
  const [drafts, setDrafts] = useState<Record<string, { display_name: string; away_message: string }>>({})

  const load = async () => {
    if (!portalUserId) return
    const [{ data: active }, { data: myShops }, { data: myProfiles }] = await Promise.all([
      supabase.rpc('gupshup_business_plan_active'),
      supabase.from('shops').select('id, name').eq('portal_user_id', portalUserId),
      supabase.rpc('list_my_business_profiles'),
    ])
    setPlanActive(!!active)
    setShops((myShops ?? []) as Shop[])
    setProfiles((myProfiles ?? []) as MyBusinessProfile[])
  }

  useEffect(() => {
    if (!loading && portalUserId) load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, portalUserId])

  const createProfile = async (shopId: string) => {
    setBusy(true)
    try {
      const shop = shops.find((s) => s.id === shopId)
      const { error } = await supabase.rpc('create_business_profile', { p_shop_id: shopId, p_display_name: shop?.name ?? '' })
      if (error) throw error
      await load()
    } catch (e) {
      toast.error(friendlyError(e))
    } finally {
      setBusy(false)
    }
  }

  const saveProfile = async (profile: MyBusinessProfile) => {
    const draft = drafts[profile.id] ?? { display_name: profile.display_name, away_message: profile.away_message ?? '' }
    setBusy(true)
    try {
      const { error } = await supabase.rpc('update_business_profile', {
        p_id: profile.id, p_display_name: draft.display_name, p_away_message: draft.away_message || null,
      })
      if (error) throw error
      toast.success(t('business.saved'))
      await load()
    } catch (e) {
      toast.error(friendlyError(e))
    } finally {
      setBusy(false)
    }
  }

  if (loading) return <div className="min-h-screen flex items-center justify-center"><LoadingDots /></div>
  if (!loggedIn) return <div className="min-h-screen flex items-center justify-center text-gs-text-muted px-6 text-center">{t('common.needAccount')}</div>

  const profiledShopIds = new Set(profiles.map((p) => p.shop_id))
  const shopsWithoutProfile = shops.filter((s) => !profiledShopIds.has(s.id))

  return (
    <div className="min-h-screen max-w-md mx-auto flex flex-col h-screen">
      <div className="flex items-center gap-3 px-5 pt-5 pb-3 shrink-0">
        <Link href="/settings" className="text-gs-text-muted hover:text-gs-text"><BackIcon /></Link>
        <h1 className="text-xl font-bold text-gs-text">{t('settings.business')}</h1>
      </div>

      <div className="flex-1 overflow-y-auto px-5 pb-20">
        {planActive === null ? (
          <div className="py-16 flex justify-center"><LoadingDots /></div>
        ) : !planActive ? (
          <div className="flex flex-col items-center text-center gap-3 py-12 px-4">
            <Store size={32} className="text-gs-text-muted" />
            <p className="font-sans text-[14px] text-gs-text font-semibold">{t('business.notSubscribedTitle')}</p>
            <p className="font-sans text-[13px] text-gs-text-muted max-w-xs">{t('business.notSubscribedHint')}</p>
          </div>
        ) : shops.length === 0 ? (
          <p className="font-sans text-[13.5px] text-gs-text-muted text-center py-12 px-4">{t('business.noShopsHint')}</p>
        ) : (
          <div className="space-y-5 pt-2">
            {shopsWithoutProfile.map((shop) => (
              <div key={shop.id} className="border border-gs-border rounded-xl p-4 flex items-center justify-between gap-3">
                <span className="font-sans text-[14px] text-gs-text font-medium">{shop.name}</span>
                <button onClick={() => createProfile(shop.id)} disabled={busy} className="bg-gs-primary text-white rounded-lg px-3 py-1.5 font-sans text-[13px] font-semibold disabled:opacity-40 cursor-pointer">
                  {t('business.createProfile')}
                </button>
              </div>
            ))}
            {profiles.map((profile) => {
              const draft = drafts[profile.id] ?? { display_name: profile.display_name, away_message: profile.away_message ?? '' }
              return (
                <div key={profile.id} className="border border-gs-border rounded-xl p-4 space-y-2.5">
                  <p className="font-sans text-[12px] text-gs-text-muted">{profile.shop_name}</p>
                  <div>
                    <label className="block font-sans text-[12px] text-gs-text-muted mb-1">{t('business.displayName')}</label>
                    <input
                      value={draft.display_name}
                      onChange={(e) => setDrafts((d) => ({ ...d, [profile.id]: { ...draft, display_name: e.target.value } }))}
                      maxLength={80}
                      className="w-full bg-gs-surface-2 text-gs-text rounded-lg px-3 py-2 text-[14px] outline-none border-2 border-transparent focus:border-gs-primary"
                    />
                  </div>
                  <div>
                    <label className="block font-sans text-[12px] text-gs-text-muted mb-1">{t('business.awayMessage')}</label>
                    <textarea
                      value={draft.away_message}
                      onChange={(e) => setDrafts((d) => ({ ...d, [profile.id]: { ...draft, away_message: e.target.value } }))}
                      placeholder={t('business.awayMessagePlaceholder')}
                      rows={2}
                      className="w-full bg-gs-surface-2 text-gs-text placeholder:text-gs-text-muted rounded-lg px-3 py-2 text-[13.5px] outline-none border-2 border-transparent focus:border-gs-primary resize-none"
                    />
                  </div>
                  <button onClick={() => saveProfile(profile)} disabled={busy} className="bg-gs-primary text-white rounded-lg px-3 py-1.5 font-sans text-[13px] font-semibold disabled:opacity-40 cursor-pointer">
                    {t('business.save')}
                  </button>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
