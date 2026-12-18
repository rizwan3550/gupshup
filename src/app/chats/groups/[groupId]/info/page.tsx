'use client'
import { useEffect, useRef, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import { Crown, UserPlus, UserMinus, LogOut, Trash2, Pencil, Check, X, Camera, ShieldCheck, Link2 } from 'lucide-react'
import { BackIcon } from '@/components/BackIcon'
import { toast } from 'sonner'
import { createClient } from '@/lib/supabase/client'
import { useMyIdentity } from '@/hooks/useMyIdentity'
import { LoadingDots } from '@/components/LoadingDots'
import { Avatar } from '@/components/Avatar'
import { friendlyError } from '@/lib/errors'
import { useLanguage } from '@/lib/i18n/LanguageContext'

interface Member { portal_user_id: string | null; admin_user_id: string | null; name: string; is_admin: boolean; avatar_url: string | null }

const MAX_AVATAR_SIZE = 5 * 1024 * 1024
const ACCEPTED_AVATAR_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif']

export default function GroupInfoPage() {
  const supabase = createClient()
  const router = useRouter()
  const { t } = useLanguage()
  const { groupId } = useParams<{ groupId: string }>()
  const { loading: userLoading, loggedIn, portalUserId, committeeAdminId } = useMyIdentity()
  const [name, setName] = useState('')
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null)
  const [description, setDescription] = useState<string | null>(null)
  const [adminOnlyPosting, setAdminOnlyPosting] = useState(false)
  const [members, setMembers] = useState<Member[]>([])
  const [loading, setLoading] = useState(true)
  const [sharingInvite, setSharingInvite] = useState(false)
  const [editingName, setEditingName] = useState(false)
  const [nameDraft, setNameDraft] = useState('')
  const [editingDescription, setEditingDescription] = useState(false)
  const [descriptionDraft, setDescriptionDraft] = useState('')
  const [uploadingAvatar, setUploadingAvatar] = useState(false)
  const [togglingPosting, setTogglingPosting] = useState(false)
  const [busy, setBusy] = useState(false)
  const avatarInputRef = useRef<HTMLInputElement>(null)

  const myId = portalUserId ?? committeeAdminId
  const isMine = (m: Member) => (m.portal_user_id !== null && m.portal_user_id === portalUserId) || (m.admin_user_id !== null && m.admin_user_id === committeeAdminId)
  const iAmAdmin = members.some((m) => isMine(m) && m.is_admin)

  const load = async () => {
    const [{ data: group }, { data: roster, error }] = await Promise.all([
      supabase.from('chat_groups').select('name, avatar_url, description, admin_only_posting').eq('id', groupId).single(),
      supabase.rpc('list_chat_group_members', { p_group_id: groupId }),
    ])
    if (error || !group) { setLoading(false); return }
    setName(group.name)
    setNameDraft(group.name)
    setAvatarUrl(group.avatar_url)
    setDescription(group.description)
    setDescriptionDraft(group.description ?? '')
    setAdminOnlyPosting(group.admin_only_posting)
    setMembers((roster ?? []) as Member[])
    setLoading(false)
  }

  useEffect(() => {
    if (userLoading || !myId) { if (!userLoading) setLoading(false); return }
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userLoading, myId, groupId])

  const saveName = async () => {
    if (busy || nameDraft.trim() === name) { setEditingName(false); return }
    setBusy(true)
    try {
      const { error } = await supabase.rpc('rename_chat_group', { p_group_id: groupId, p_name: nameDraft.trim() })
      if (error) throw error
      setName(nameDraft.trim())
      setEditingName(false)
    } catch (e) {
      toast.error(friendlyError(e))
    } finally {
      setBusy(false)
    }
  }

  const pickAvatar = () => avatarInputRef.current?.click()
  const onAvatarChosen = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    if (!ACCEPTED_AVATAR_TYPES.includes(file.type)) { toast.error(t('profile.invalidType')); return }
    if (file.size > MAX_AVATAR_SIZE) { toast.error(t('profile.tooLarge')); return }
    setUploadingAvatar(true)
    try {
      const fileName = `${Date.now()}_${file.name.replace(/\s+/g, '_')}`
      const { data, error: upErr } = await supabase.storage.from('images').upload(fileName, file)
      if (upErr) throw upErr
      const { data: urlData } = supabase.storage.from('images').getPublicUrl(data.path)
      const { error } = await supabase.rpc('set_chat_group_avatar_url', { p_group_id: groupId, p_avatar_url: urlData.publicUrl })
      if (error) throw error
      setAvatarUrl(urlData.publicUrl)
    } catch (e) {
      toast.error(friendlyError(e))
    } finally {
      setUploadingAvatar(false)
    }
  }

  const saveDescription = async () => {
    if (busy) return
    setBusy(true)
    try {
      const { error } = await supabase.rpc('set_chat_group_description', { p_group_id: groupId, p_description: descriptionDraft.trim() || null })
      if (error) throw error
      setDescription(descriptionDraft.trim() || null)
      setEditingDescription(false)
    } catch (e) {
      toast.error(friendlyError(e))
    } finally {
      setBusy(false)
    }
  }

  const togglePostingMode = async () => {
    if (togglingPosting) return
    setTogglingPosting(true)
    const next = !adminOnlyPosting
    try {
      const { error } = await supabase.rpc('set_chat_group_posting_mode', { p_group_id: groupId, p_admin_only: next })
      if (error) throw error
      setAdminOnlyPosting(next)
    } catch (e) {
      toast.error(friendlyError(e))
    } finally {
      setTogglingPosting(false)
    }
  }

  const shareInvite = async (fresh = false) => {
    if (sharingInvite) return
    if (fresh && !confirm(t('groupInfo.resetInviteLinkConfirm'))) return
    setSharingInvite(true)
    try {
      const { data, error } = await supabase.rpc(fresh ? 'regenerate_group_invite_code' : 'get_or_create_group_invite_code', { p_group_id: groupId })
      if (error) throw error
      const url = `https://gupshup.dhabpari.com/join/${data as string}`
      if (navigator.share) {
        await navigator.share({ title: name, text: t('groupInfo.shareInviteText', { name }), url })
      } else {
        await navigator.clipboard.writeText(url)
        toast.success(t('groupInfo.inviteLinkCopied'))
      }
    } catch (e) {
      if ((e as { name?: string })?.name !== 'AbortError') toast.error(friendlyError(e))
    } finally {
      setSharingInvite(false)
    }
  }

  const removeMember = async (m: Member) => {
    if (busy || !confirm(t('groupInfo.removeMemberConfirm', { name: m.name }))) return
    setBusy(true)
    try {
      const { error } = await supabase.rpc('remove_chat_group_member', {
        p_group_id: groupId, p_target_portal_user_id: m.portal_user_id, p_target_admin_user_id: m.admin_user_id,
      })
      if (error) throw error
      await load()
    } catch (e) {
      toast.error(friendlyError(e))
    } finally {
      setBusy(false)
    }
  }

  const toggleAdmin = async (m: Member) => {
    if (busy) return
    setBusy(true)
    try {
      const { error } = await supabase.rpc('set_chat_group_admin', {
        p_group_id: groupId, p_target_portal_user_id: m.portal_user_id, p_target_admin_user_id: m.admin_user_id, p_is_admin: !m.is_admin,
      })
      if (error) throw error
      await load()
    } catch (e) {
      toast.error(friendlyError(e))
    } finally {
      setBusy(false)
    }
  }

  const leaveGroup = async () => {
    if (busy || !confirm(t('groupInfo.leaveGroupConfirm'))) return
    setBusy(true)
    try {
      const { error } = await supabase.rpc('leave_chat_group', { p_group_id: groupId })
      if (error) throw error
      router.push('/')
    } catch (e) {
      toast.error(friendlyError(e))
      setBusy(false)
    }
  }

  const deleteGroup = async () => {
    if (busy || !confirm(t('groupInfo.deleteGroupConfirm'))) return
    setBusy(true)
    try {
      const { error } = await supabase.rpc('delete_chat_group', { p_group_id: groupId })
      if (error) throw error
      router.push('/')
    } catch (e) {
      toast.error(friendlyError(e))
      setBusy(false)
    }
  }

  if (loading || userLoading) return <div className="min-h-screen flex items-center justify-center"><LoadingDots /></div>
  if (!loggedIn || !myId) return <div className="min-h-screen flex items-center justify-center text-gs-text-muted px-6 text-center">{t('chat.needAccountGroups')}</div>

  return (
    <div className="min-h-screen max-w-2xl mx-auto px-4 py-4">
      <div className="flex items-center gap-3 mb-4">
        <Link href={`/chats/groups/${groupId}`} className="text-gs-text-muted hover:text-gs-text"><BackIcon /></Link>
        <h1 className="font-bold text-gs-text">{t('groupInfo.title')}</h1>
      </div>

      <div className="flex flex-col items-center gap-2 mb-4">
        {iAmAdmin ? (
          <button onClick={pickAvatar} disabled={uploadingAvatar} className="relative cursor-pointer disabled:opacity-60" title={t('groupInfo.changeGroupPhotoTitle')}>
            <Avatar url={avatarUrl} name={name} size={88} />
            <span className="absolute bottom-0 right-0 bg-gs-primary text-white rounded-full w-7 h-7 flex items-center justify-center border-2 border-gs-bg">
              <Camera size={13} />
            </span>
          </button>
        ) : (
          <Avatar url={avatarUrl} name={name} size={88} />
        )}
        <input ref={avatarInputRef} type="file" accept="image/*" className="hidden" onChange={onAvatarChosen} />
        {uploadingAvatar && <p className="text-[12px] text-gs-text-muted font-sans">{t('profile.uploading')}</p>}
      </div>

      <div className="bg-gs-surface border border-gs-border rounded-2xl p-4 mb-4">
        {editingName ? (
          <div className="flex items-center gap-2">
            <input
              autoFocus
              value={nameDraft}
              onChange={(e) => setNameDraft(e.target.value)}
              maxLength={100}
              className="flex-1 bg-gs-surface-2 border border-gs-border rounded-xl px-3 py-2 text-[14px] font-sans outline-none focus:border-gs-primary"
            />
            <button onClick={saveName} disabled={busy} className="text-gs-primary cursor-pointer disabled:opacity-50"><Check size={18} /></button>
            <button onClick={() => { setEditingName(false); setNameDraft(name) }} className="text-gs-text-muted cursor-pointer"><X size={18} /></button>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-2">
            <p className="font-semibold text-gs-text truncate">{name}</p>
            {iAmAdmin && (
              <button onClick={() => setEditingName(true)} className="text-gs-text-muted hover:text-gs-text cursor-pointer shrink-0"><Pencil size={16} /></button>
            )}
          </div>
        )}
      </div>

      <div className="bg-gs-surface border border-gs-border rounded-2xl p-4 mb-4">
        {editingDescription ? (
          <div className="flex flex-col gap-2">
            <textarea
              autoFocus
              value={descriptionDraft}
              onChange={(e) => setDescriptionDraft(e.target.value)}
              maxLength={500}
              rows={3}
              placeholder={t('groupInfo.descriptionPlaceholder')}
              className="w-full bg-gs-surface-2 border border-gs-border rounded-xl px-3 py-2 text-[13.5px] font-sans outline-none focus:border-gs-primary resize-none"
            />
            <div className="flex items-center justify-end gap-2">
              <button onClick={() => { setEditingDescription(false); setDescriptionDraft(description ?? '') }} className="text-gs-text-muted cursor-pointer"><X size={18} /></button>
              <button onClick={saveDescription} disabled={busy} className="text-gs-primary cursor-pointer disabled:opacity-50"><Check size={18} /></button>
            </div>
          </div>
        ) : (
          <div className="flex items-start justify-between gap-2">
            <p className={`text-[13.5px] font-sans ${description ? 'text-gs-text' : 'text-gs-text-muted italic'}`}>
              {description ?? (iAmAdmin ? t('groupInfo.descriptionPlaceholder') : t('groupInfo.noDescription'))}
            </p>
            {iAmAdmin && (
              <button onClick={() => setEditingDescription(true)} className="text-gs-text-muted hover:text-gs-text cursor-pointer shrink-0"><Pencil size={16} /></button>
            )}
          </div>
        )}
      </div>

      {iAmAdmin && (
        <button
          onClick={togglePostingMode}
          disabled={togglingPosting}
          className="w-full flex items-center justify-between gap-2 bg-gs-surface border border-gs-border rounded-2xl p-4 mb-4 cursor-pointer disabled:opacity-60"
        >
          <span className="flex items-center gap-2.5 text-[13.5px] font-sans font-semibold text-gs-text">
            <ShieldCheck size={16} className="text-gs-text-muted" /> {t('groupInfo.onlyAdminsToggleLabel')}
          </span>
          <span className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${adminOnlyPosting ? 'bg-gs-primary' : 'bg-gs-surface-2'}`}>
            <span className={`inline-block h-5 w-5 transform rounded-full bg-white transition-transform ${adminOnlyPosting ? 'translate-x-5' : 'translate-x-1'}`} />
          </span>
        </button>
      )}

      {iAmAdmin && (
        <div className="bg-gs-surface border border-gs-border rounded-2xl mb-4 overflow-hidden">
          <button
            onClick={() => shareInvite(false)}
            disabled={sharingInvite}
            className="w-full flex items-center gap-2.5 p-4 cursor-pointer disabled:opacity-60 text-start"
          >
            <Link2 size={16} className="text-gs-text-muted shrink-0" />
            <span className="text-[13.5px] font-sans font-semibold text-gs-text">{t('groupInfo.shareInviteLink')}</span>
          </button>
          <button
            onClick={() => shareInvite(true)}
            disabled={sharingInvite}
            className="w-full text-start px-4 pb-3.5 -mt-1 text-[12px] font-sans text-gs-text-muted hover:text-gs-text cursor-pointer disabled:opacity-60"
          >
            {t('groupInfo.resetInviteLink')}
          </button>
        </div>
      )}

      <div className="flex items-center justify-between mb-2 px-1">
        <p className="text-[13px] font-sans font-semibold text-gs-text-muted">{t('groupInfo.membersCount', { count: members.length })}</p>
        {iAmAdmin && (
          <Link href={`/chats/groups/${groupId}/add-member`} className="flex items-center gap-1 text-[13px] font-sans font-semibold text-gs-primary cursor-pointer">
            <UserPlus size={15} /> {t('groupInfo.add')}
          </Link>
        )}
      </div>

      <div className="flex flex-col gap-2 mb-6">
        {members.map((m) => {
          const key = `${m.portal_user_id ?? ''}-${m.admin_user_id ?? ''}`
          const mine = isMine(m)
          return (
            <div key={key} className="flex items-center justify-between gap-3 bg-gs-surface border border-gs-border rounded-2xl p-3.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <Avatar url={m.avatar_url} name={m.name} size={32} />
                <p className="font-sans text-[14px] text-gs-text truncate">{m.name}{mine ? t('groupInfo.youSuffix') : ''}</p>
                {m.is_admin && <Crown size={14} className="text-amber-500 shrink-0" />}
              </div>
              {iAmAdmin && !mine && (
                <div className="flex items-center gap-3 shrink-0">
                  <button onClick={() => toggleAdmin(m)} disabled={busy} className="text-[11.5px] font-sans font-semibold text-gs-text-muted hover:text-gs-text cursor-pointer disabled:opacity-50">
                    {m.is_admin ? t('groupInfo.dismissAsAdmin') : t('groupInfo.makeAdmin')}
                  </button>
                  <button onClick={() => removeMember(m)} disabled={busy} className="text-red-400 hover:text-red-600 cursor-pointer disabled:opacity-50"><UserMinus size={16} /></button>
                </div>
              )}
            </div>
          )
        })}
      </div>

      <div className="flex flex-col gap-2">
        <button onClick={leaveGroup} disabled={busy} className="flex items-center gap-2 text-[14px] font-sans font-semibold text-gs-text px-1 py-2 cursor-pointer disabled:opacity-50">
          <LogOut size={16} /> {t('groupInfo.leaveGroup')}
        </button>
        {iAmAdmin && (
          <button onClick={deleteGroup} disabled={busy} className="flex items-center gap-2 text-[14px] font-sans font-semibold text-red-500 px-1 py-2 cursor-pointer disabled:opacity-50">
            <Trash2 size={16} /> {t('groupInfo.deleteGroup')}
          </button>
        )}
      </div>
    </div>
  )
}
