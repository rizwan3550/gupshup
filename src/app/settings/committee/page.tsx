'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { ClipboardList, Plus, Trash2 } from 'lucide-react'
import { BackIcon } from '@/components/BackIcon'
import { LoadingDots } from '@/components/LoadingDots'
import { createClient } from '@/lib/supabase/client'
import { useMyIdentity } from '@/hooks/useMyIdentity'
import { useLanguage } from '@/lib/i18n/LanguageContext'
import { toast } from 'sonner'
import { friendlyError } from '@/lib/errors'

interface Task {
  id: string; title: string; description: string | null; budget_pkr: number | null
  status: string; assigned_to_name: string | null; due_date: string | null; created_at: string
}

const STATUS_OPTIONS = ['open', 'in_progress', 'done', 'cancelled'] as const

export default function CommitteeSettingsPage() {
  const supabase = createClient()
  const { t } = useLanguage()
  const { loading, loggedIn, committeeAdminId } = useMyIdentity()
  const [planActive, setPlanActive] = useState<boolean | null>(null)
  const [tasks, setTasks] = useState<Task[]>([])
  const [busy, setBusy] = useState(false)
  const [showNew, setShowNew] = useState(false)
  const [newTitle, setNewTitle] = useState('')
  const [newBudget, setNewBudget] = useState('')
  const [newDueDate, setNewDueDate] = useState('')

  const load = async () => {
    if (!committeeAdminId) return
    const [{ data: active }, { data: rows }] = await Promise.all([
      supabase.rpc('gupshup_committee_plan_active'),
      supabase.rpc('list_committee_tasks'),
    ])
    setPlanActive(!!active)
    setTasks((rows ?? []) as Task[])
  }

  useEffect(() => {
    if (!loading && committeeAdminId) load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, committeeAdminId])

  const createTask = async () => {
    if (!newTitle.trim()) return
    setBusy(true)
    try {
      const { error } = await supabase.rpc('create_committee_task', {
        p_title: newTitle.trim(),
        p_budget_pkr: newBudget ? Number(newBudget) : null,
        p_due_date: newDueDate || null,
      })
      if (error) throw error
      setNewTitle(''); setNewBudget(''); setNewDueDate(''); setShowNew(false)
      await load()
    } catch (e) {
      toast.error(friendlyError(e))
    } finally {
      setBusy(false)
    }
  }

  const setStatus = async (taskId: string, status: string) => {
    setBusy(true)
    try {
      const { error } = await supabase.rpc('update_committee_task_status', { p_task_id: taskId, p_status: status })
      if (error) throw error
      await load()
    } catch (e) {
      toast.error(friendlyError(e))
    } finally {
      setBusy(false)
    }
  }

  const removeTask = async (taskId: string) => {
    if (!confirm(t('committee.confirmDeleteTask'))) return
    setBusy(true)
    try {
      const { error } = await supabase.rpc('delete_committee_task', { p_task_id: taskId })
      if (error) throw error
      await load()
    } catch (e) {
      toast.error(friendlyError(e))
    } finally {
      setBusy(false)
    }
  }

  if (loading) return <div className="min-h-screen flex items-center justify-center"><LoadingDots /></div>
  if (!loggedIn || !committeeAdminId) return <div className="min-h-screen flex items-center justify-center text-gs-text-muted px-6 text-center">{t('chat.committeeNotLinked')}</div>

  return (
    <div className="min-h-screen max-w-md mx-auto flex flex-col h-screen">
      <div className="flex items-center gap-3 px-5 pt-5 pb-3 shrink-0">
        <Link href="/settings" className="text-gs-text-muted hover:text-gs-text"><BackIcon /></Link>
        <h1 className="text-xl font-bold text-gs-text flex-1">{t('settings.committee')}</h1>
        <button onClick={() => setShowNew((v) => !v)} className="text-gs-primary cursor-pointer p-1" title={t('committee.newTask')}>
          <Plus size={22} />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-5 pb-20">
        {planActive === null ? (
          <div className="py-16 flex justify-center"><LoadingDots /></div>
        ) : !planActive ? (
          <div className="flex flex-col items-center text-center gap-3 py-12 px-4">
            <ClipboardList size={32} className="text-gs-text-muted" />
            <p className="font-sans text-[14px] text-gs-text font-semibold">{t('committee.notSubscribedTitle')}</p>
            <p className="font-sans text-[13px] text-gs-text-muted max-w-xs">{t('committee.notSubscribedHint')}</p>
          </div>
        ) : (
          <div className="pt-2">
            <p className="font-sans text-[12px] text-gs-text-muted mb-3">{t('committee.hint')}</p>

            {showNew && (
              <div className="border border-gs-border rounded-xl p-4 space-y-2.5 mb-4">
                <input
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder={t('committee.taskTitlePlaceholder')}
                  maxLength={200}
                  className="w-full bg-gs-surface-2 text-gs-text placeholder:text-gs-text-muted rounded-lg px-3 py-2 text-[14px] outline-none border-2 border-transparent focus:border-gs-primary"
                />
                <div className="flex gap-2">
                  <input
                    value={newBudget}
                    onChange={(e) => setNewBudget(e.target.value.replace(/[^0-9]/g, ''))}
                    placeholder={t('committee.budgetPlaceholder')}
                    className="flex-1 bg-gs-surface-2 text-gs-text placeholder:text-gs-text-muted rounded-lg px-3 py-2 text-[13.5px] outline-none border-2 border-transparent focus:border-gs-primary"
                  />
                  <input
                    type="date"
                    value={newDueDate}
                    onChange={(e) => setNewDueDate(e.target.value)}
                    className="flex-1 bg-gs-surface-2 text-gs-text rounded-lg px-3 py-2 text-[13.5px] outline-none border-2 border-transparent focus:border-gs-primary"
                  />
                </div>
                <button onClick={createTask} disabled={busy || !newTitle.trim()} className="w-full bg-gs-primary text-white rounded-lg py-2 font-sans text-[13.5px] font-semibold disabled:opacity-40 cursor-pointer">
                  {t('committee.addTask')}
                </button>
              </div>
            )}

            {tasks.length === 0 ? (
              <p className="font-sans text-[13.5px] text-gs-text-muted text-center py-10">{t('committee.noTasksHint')}</p>
            ) : (
              <div className="space-y-2.5">
                {tasks.map((task) => (
                  <div key={task.id} className="border border-gs-border rounded-xl p-3.5">
                    <div className="flex items-start justify-between gap-2">
                      <p className={`font-sans text-[14px] text-gs-text font-medium flex-1 min-w-0 ${task.status === 'done' ? 'line-through text-gs-text-muted' : ''}`}>{task.title}</p>
                      <button onClick={() => removeTask(task.id)} className="text-gs-text-muted hover:text-red-500 cursor-pointer shrink-0"><Trash2 size={15} /></button>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1.5">
                      {task.budget_pkr != null && <span className="font-sans text-[12px] text-gs-text-muted">Rs {Number(task.budget_pkr).toLocaleString()}</span>}
                      {task.due_date && <span className="font-sans text-[12px] text-gs-text-muted">{task.due_date}</span>}
                      {task.assigned_to_name && <span className="font-sans text-[12px] text-gs-text-muted">{task.assigned_to_name}</span>}
                    </div>
                    <select
                      value={task.status}
                      onChange={(e) => setStatus(task.id, e.target.value)}
                      disabled={busy}
                      className="mt-2 bg-gs-surface-2 text-gs-text rounded-lg px-2.5 py-1.5 text-[12.5px] outline-none border border-gs-border cursor-pointer"
                    >
                      {STATUS_OPTIONS.map((s) => <option key={s} value={s}>{t(`committee.status.${s}`)}</option>)}
                    </select>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
