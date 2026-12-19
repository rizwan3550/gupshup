'use client'
import { useEffect, useState } from 'react'
import { X, Plus } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { useLanguage } from '@/lib/i18n/LanguageContext'

interface Folder { id: string; name: string; group_ids: string[] }

export function AddToFolderModal({ groupId, onClose }: { groupId: string; onClose: () => void }) {
  const supabase = createClient()
  const { t } = useLanguage()
  const [folders, setFolders] = useState<Folder[] | null>(null)
  const [newName, setNewName] = useState('')

  const load = () => {
    supabase.rpc('list_my_chat_folders').then(({ data }) => setFolders((data ?? []) as Folder[]))
  }
  useEffect(load, [])

  const toggle = async (folder: Folder) => {
    const inFolder = folder.group_ids.includes(groupId)
    await supabase.rpc('set_chat_in_folder', { p_folder_id: folder.id, p_group_id: groupId, p_in: !inFolder })
    load()
  }

  const createAndAdd = async () => {
    if (!newName.trim()) return
    const { data: folderId } = await supabase.rpc('create_chat_folder', { p_name: newName.trim() })
    if (folderId) await supabase.rpc('set_chat_in_folder', { p_folder_id: folderId, p_group_id: groupId, p_in: true })
    setNewName('')
    load()
  }

  return (
    <div className="fixed inset-0 bg-black/50 z-[100] flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-gs-surface rounded-lg p-5 w-full max-w-sm shadow-xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-sans text-[14px] font-bold text-gs-text">{t('folders.addToFolderTitle')}</h3>
          <button onClick={onClose} className="cursor-pointer text-gs-text-muted hover:text-gs-text"><X size={18} /></button>
        </div>
        <div className="space-y-1.5 mb-3 max-h-56 overflow-y-auto">
          {(folders ?? []).map((f) => (
            <label key={f.id} className="flex items-center gap-2.5 font-sans text-[13.5px] text-gs-text cursor-pointer select-none px-1 py-1.5">
              <input type="checkbox" checked={f.group_ids.includes(groupId)} onChange={() => toggle(f)} className="accent-gs-primary" />
              {f.name}
            </label>
          ))}
          {folders !== null && folders.length === 0 && (
            <p className="font-sans text-[13px] text-gs-text-muted px-1">{t('folders.noneYet')}</p>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          <input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') createAndAdd() }}
            placeholder={t('folders.newFolderPlaceholder')}
            maxLength={40}
            className="flex-1 bg-gs-surface-2 text-gs-text placeholder:text-gs-text-muted rounded-lg px-3 py-2 text-[13.5px] outline-none border-2 border-transparent focus:border-gs-primary"
          />
          <button onClick={createAndAdd} disabled={!newName.trim()} className="bg-gs-primary text-white rounded-lg p-2 disabled:opacity-40 cursor-pointer"><Plus size={16} /></button>
        </div>
      </div>
    </div>
  )
}
