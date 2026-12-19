'use client'
import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useLanguage } from '@/lib/i18n/LanguageContext'

interface PollOptionResult {
  option_id: string
  option_text: string
  position: number
  vote_count: number
  voted_by_me: boolean
}

export function PollBubble({ messageId, question, isMine }: { messageId: string; question: string; isMine: boolean }) {
  const supabase = createClient()
  const { t } = useLanguage()
  const [results, setResults] = useState<PollOptionResult[] | null>(null)
  const [allowMultiple, setAllowMultiple] = useState(false)
  const [closed, setClosed] = useState(false)
  const [isCommitteeVote, setIsCommitteeVote] = useState(false)
  const [busy, setBusy] = useState(false)

  const load = () => {
    supabase.rpc('get_poll_results', { p_message_id: messageId }).then(({ data }) => setResults((data ?? []) as PollOptionResult[]))
    supabase.from('chat_polls').select('allow_multiple, closed_at, is_committee_vote, closes_at').eq('message_id', messageId).single().then(({ data }) => {
      if (data) {
        setAllowMultiple(data.allow_multiple)
        setIsCommitteeVote(data.is_committee_vote)
        setClosed(!!data.closed_at || (!!data.closes_at && new Date(data.closes_at) <= new Date()))
      }
    })
  }

  useEffect(() => {
    load()
    // One table-wide subscription per open poll bubble -- fine at GupShup's
    // village scale, not meant to scale to many simultaneous large polls.
    const channel = supabase
      .channel(`poll-votes:${messageId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'chat_poll_votes' }, load)
      .subscribe()
    return () => { supabase.removeChannel(channel) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [messageId])

  const totalVotes = results?.reduce((sum, r) => sum + Number(r.vote_count), 0) ?? 0

  const vote = async (optionId: string, alreadyVoted: boolean) => {
    setBusy(true)
    try {
      if (alreadyVoted && allowMultiple) {
        await supabase.rpc('retract_poll_vote', { p_option_id: optionId })
      } else {
        await supabase.rpc('cast_poll_vote', { p_option_id: optionId })
      }
      load()
    } finally {
      setBusy(false)
    }
  }

  const closePoll = async () => {
    setBusy(true)
    try {
      await supabase.rpc('close_poll', { p_message_id: messageId })
      setClosed(true)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="min-w-[220px]">
      <p className="font-sans text-[14.5px] font-semibold mb-2">{isCommitteeVote ? '🗳️' : '📊'} {question}</p>
      {isCommitteeVote && <p className="font-sans text-[11px] text-gs-text-muted -mt-1.5 mb-2">{t('poll.committeeVoteBadge')}</p>}
      <div className="space-y-1.5">
        {(results ?? []).map((r) => {
          const pct = totalVotes > 0 ? Math.round((Number(r.vote_count) / totalVotes) * 100) : 0
          return (
            <button
              key={r.option_id}
              disabled={busy || closed}
              onClick={() => vote(r.option_id, r.voted_by_me)}
              className="w-full text-start relative rounded-lg overflow-hidden border border-gs-border/40 disabled:cursor-default cursor-pointer"
            >
              <div className="absolute inset-y-0 start-0 bg-gs-primary/15" style={{ width: `${pct}%` }} />
              <div className="relative flex items-center justify-between gap-2 px-2.5 py-1.5">
                <span className="font-sans text-[13.5px] flex items-center gap-1.5">
                  {r.voted_by_me && <span className="text-gs-primary">✓</span>}
                  {r.option_text}
                </span>
                <span className="font-sans text-[12px] text-gs-text-muted shrink-0">{pct}%</span>
              </div>
            </button>
          )
        })}
      </div>
      <p className="font-sans text-[11.5px] text-gs-text-muted mt-1.5">
        {closed ? t('poll.closed') : t('poll.voteCount', { count: totalVotes })}
        {isMine && !closed && <button onClick={closePoll} disabled={busy} className="ms-2 underline cursor-pointer">{t('poll.close')}</button>}
      </p>
    </div>
  )
}
