'use client'
import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { X, Image as ImageIcon, Send } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { useLanguage } from '@/lib/i18n/LanguageContext'
import { toast } from 'sonner'
import { friendlyError } from '@/lib/errors'

const MAX_SIZE = 5 * 1024 * 1024
const ACCEPTED = ['image/jpeg', 'image/png', 'image/webp', 'image/gif']
const BACKGROUNDS = ['#0f9d8f', '#e07a5f', '#3d5a80', '#9b5de5', '#f4a259', '#577590', '#e76f51', '#2a9d8f']

export default function AddStatusPage() {
  const supabase = createClient()
  const router = useRouter()
  const { t } = useLanguage()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [text, setText] = useState('')
  const [bgColor, setBgColor] = useState(BACKGROUNDS[0])
  const [imageFile, setImageFile] = useState<File | null>(null)
  const [imagePreview, setImagePreview] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const pickImage = () => fileInputRef.current?.click()

  const onImageChosen = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    if (!ACCEPTED.includes(file.type)) { toast.error(t('profile.invalidType')); return }
    if (file.size > MAX_SIZE) { toast.error(t('profile.tooLarge')); return }
    setImageFile(file)
    setImagePreview(URL.createObjectURL(file))
  }

  const post = async () => {
    if (!imageFile && !text.trim()) return
    setBusy(true)
    try {
      let attachmentUrl: string | null = null
      if (imageFile) {
        const fileName = `status_${Date.now()}_${imageFile.name.replace(/\s+/g, '_')}`
        const { data, error: upErr } = await supabase.storage.from('images').upload(fileName, imageFile)
        if (upErr) throw upErr
        attachmentUrl = supabase.storage.from('images').getPublicUrl(data.path).data.publicUrl
      }
      const { error } = await supabase.rpc('post_status', {
        p_kind: imageFile ? 'image' : 'text',
        p_body: text.trim() || null,
        p_background_color: imageFile ? null : bgColor,
        p_attachment_url: attachmentUrl,
      })
      if (error) throw error
      router.push('/status')
    } catch (e) {
      toast.error(friendlyError(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="min-h-screen max-w-md mx-auto flex flex-col h-screen">
      <div className="flex items-center gap-3 px-5 pt-5 pb-3 shrink-0">
        <button onClick={() => router.back()} className="text-gs-text-muted hover:text-gs-text cursor-pointer"><X size={22} /></button>
        <h1 className="text-xl font-bold text-gs-text flex-1">{t('status.addTitle')}</h1>
        <button onClick={pickImage} className="text-gs-text-muted hover:text-gs-text cursor-pointer p-1" title={t('status.addPhoto')}><ImageIcon size={20} /></button>
        <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={onImageChosen} />
      </div>

      <div className="flex-1 flex flex-col items-center justify-center px-5">
        {imagePreview ? (
          <div className="relative w-full max-w-sm">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={imagePreview} alt="" className="w-full rounded-2xl object-cover max-h-[55vh]" />
            <button onClick={() => { setImageFile(null); setImagePreview(null) }} className="absolute top-2 end-2 bg-black/50 text-white rounded-full w-8 h-8 flex items-center justify-center cursor-pointer"><X size={16} /></button>
          </div>
        ) : (
          <div className="w-full max-w-sm aspect-[3/4] rounded-2xl flex items-center justify-center p-6" style={{ backgroundColor: bgColor }}>
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={t('status.textPlaceholder')}
              maxLength={700}
              rows={5}
              className="w-full bg-transparent text-white placeholder:text-white/70 text-center text-[20px] font-sans font-semibold outline-none resize-none"
              autoFocus
            />
          </div>
        )}
        {!imagePreview && (
          <div className="flex items-center gap-2.5 mt-5">
            {BACKGROUNDS.map((c) => (
              <button
                key={c}
                onClick={() => setBgColor(c)}
                className={`w-7 h-7 rounded-full cursor-pointer ${bgColor === c ? 'ring-2 ring-offset-2 ring-gs-primary ring-offset-gs-bg' : ''}`}
                style={{ backgroundColor: c }}
              />
            ))}
          </div>
        )}
        {imagePreview && (
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={t('status.captionPlaceholder')}
            maxLength={700}
            className="w-full max-w-sm mt-4 bg-gs-surface-2 text-gs-text placeholder:text-gs-text-muted rounded-full px-4 py-2.5 text-[14px] outline-none border-2 border-transparent focus:border-gs-primary"
          />
        )}
      </div>

      <div className="px-5 pb-6 pt-3">
        <button
          onClick={post}
          disabled={busy || (!imageFile && !text.trim())}
          className="w-full bg-gs-primary text-white rounded-full py-3 font-sans text-[15px] font-semibold disabled:opacity-40 cursor-pointer flex items-center justify-center gap-2"
        >
          <Send size={16} /> {t('status.postButton')}
        </button>
      </div>
    </div>
  )
}
