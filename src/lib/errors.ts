// A trimmed port of dhab-pari's src/lib/errors.ts (English-only — GupShup
// doesn't carry the bilingual UI the main portal has yet) — turns a raw
// Postgres/Supabase error into something a reader can act on, while
// passing through this app's own RAISE EXCEPTION text untouched (those are
// already written for humans).

interface PgLikeError {
  message?: string
  code?: string
}

const PERMISSION_MESSAGE = "You don't have permission to do this. Ask an admin if you need access."

function looksMachineGenerated(raw: string): boolean {
  return /^(new row violates|duplicate key|null value|insert or update|update or delete|column .* does not exist|relation .* does not exist)/i.test(raw)
}

export function friendlyError(error: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (!error) return fallback
  const e = (typeof error === 'object' ? error : {}) as PgLikeError
  const raw = (e.message ?? (typeof error === 'string' ? error : '')).trim()
  const code = e.code ?? ''
  const lower = raw.toLowerCase()

  if (code === '42501' || lower.includes('row-level security') || lower.includes('permission denied')) return PERMISSION_MESSAGE
  if (code === 'PGRST301' || lower.includes('jwt expired') || lower.includes('invalid token')) return 'Your session has expired. Please log in again.'
  if (code === '23505' || lower.includes('duplicate key')) return 'This already exists — it looks like a duplicate.'
  if (lower.includes('failed to fetch') || lower.includes('networkerror')) return 'Could not reach the server. Check your internet connection and try again.'

  if (raw && !looksMachineGenerated(raw)) return raw
  return fallback
}
