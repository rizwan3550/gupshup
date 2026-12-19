'use client'
import { useState } from 'react'
import { X, Plus, Trash2 } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { useLanguage } from '@/lib/i18n/LanguageContext'
import { friendlyError } from '@/lib/errors'
import { toast } from 'sonner'

export function CreatePollModal({ groupId, committeeVote = false, onClose, onCreated }: { groupId: string; committeeVote?: boolean; onClose: () => void; onCreated: () => void }) {
  const supabase = createClient()
  const { t } = useLanguage()
  const [question, setQuestion] = useState('')
  const [options, setOptions] = useState(['', ''])
  const [allowMultiple, setAllowMultiple] = useState(false)
  const [closesAt, setClosesAt] = useState('')
  const [busy, setBusy] = useState(false)

  const setOption = (i: number, v: string) => setOptions((opts) => opts.map((o, idx) => (idx === i ? v : o)))
  const addOption = () => { if (options.length < 12) setOptions((opts) => [...opts, '']) }
  const removeOption = (i: number) => setOptions((opts) => (opts.length > 2 ? opts.filter((_, idx) => idx !== i) : opts))

  const create = async () => {
    const cleanOptions = options.map((o) => o.trim()).filter((o) => o.length > 0)
    if (!question.trim() || cleanOptions.length < 2) return
    setBusy(true)
    try {
      const { error } = committeeVote
        ? await supabase.rpc('create_committee_vote', {
            p_question: question.trim(), p_options: cleanOptions, p_allow_multiple: allowMultiple,
            p_closes_at: closesAt ? new Date(closesAt).toISOString() : null,
          })
        : await supabase.rpc('create_poll', {
            p_group_id: groupId, p_question: question.trim(), p_options: cleanOptions, p_allow_multiple: allowMultiple,
          })
      if (error) throw error
      onCreated()
      onClose()
    } catch (e) {
      toast.error(friendlyError(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="fixed inset-0 bg-black/50 z-[100] flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-gs-surface rounded-lg p-5 w-full max-w-sm shadow-xl max-h-[85vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-sans text-[14px] font-bold text-gs-text">{committeeVote ? t('poll.committeeVoteTitle') : t('poll.createTitle')}</h3>
          <button onClick={onClose} className="cursor-pointer text-gs-text-muted hover:text-gs-text"><X size={18} /></button>
        </div>
        <input
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder={t('poll.questionPlaceholder')}
          maxLength={2000}
          className="w-full bg-gs-surface-2 text-gs-text placeholder:text-gs-text-muted rounded-lg px-3 py-2 text-[14px] outline-none border-2 border-transparent focus:border-gs-primary mb-3"
        />
        <div className="space-y-2 mb-2">
          {options.map((opt, i) => (
            <div key={i} className="flex items-center gap-1.5">
              <input
                value={opt}
                onChange={(e) => setOption(i, e.target.value)}
                placeholder={t('poll.optionPlaceholder', { n: i + 1 })}
                maxLength={200}
                className="flex-1 bg-gs-surface-2 text-gs-text placeholder:text-gs-text-muted rounded-lg px-3 py-2 text-[13.5px] outline-none border-2 border-transparent focus:border-gs-primary"
              />
              {options.length > 2 && (
                <button onClick={() => removeOption(i)} className="text-gs-text-muted hover:text-red-500 p-1 cursor-pointer"><Trash2 size={15} /></button>
              )}
            </div>
          ))}
        </div>
        {options.length < 12 && (
          <button onClick={addOption} className="flex items-center gap-1.5 text-gs-primary font-sans text-[13px] cursor-pointer mb-3">
            <Plus size={15} /> {t('poll.addOption')}
          </button>
        )}
        <label className="flex items-center gap-2 font-sans text-[13px] text-gs-text mb-4 cursor-pointer select-none">
          <input type="checkbox" checked={allowMultiple} onChange={(e) => setAllowMultiple(e.target.checked)} className="accent-gs-primary" />
          {t('poll.allowMultiple')}
        </label>
        {committeeVote && (
          <label className="block font-sans text-[13px] text-gs-text mb-4">
            <span className="block mb-1.5">{t('poll.closesAtLabel')}</span>
            <input
              type="datetime-local"
              value={closesAt}
              onChange={(e) => setClosesAt(e.target.value)}
              className="w-full bg-gs-surface-2 text-gs-text rounded-lg px-3 py-2 text-[13.5px] outline-none border-2 border-transparent focus:border-gs-primary"
            />
          </label>
        )}
        <button
          onClick={create}
          disabled={busy || !question.trim() || options.filter((o) => o.trim()).length < 2}
          className="w-full bg-gs-primary text-white rounded-lg py-2.5 font-sans text-[14px] font-semibold disabled:opacity-40 cursor-pointer"
        >
          {t('poll.send')}
        </button>
      </div>
    </div>
  )
}
