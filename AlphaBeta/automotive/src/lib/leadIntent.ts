/** First-party lead packet for Alpha stamps. FindMe can subscribe later via CustomEvent. */

export type LeadDraft = {
  service?: string
  phone?: string
  source: string
  at: number
}

export type LeadIntent = {
  name: string
  phone: string
  email?: string
  brand: string
  model: string
  year?: string
  km?: string
  service: string
  description: string
  contact: 'phone' | 'email' | 'app'
  shopPiva: string
  shopCity: string
  shopName: string
  source: string
  at: number
}

const storagePath = import.meta.env.SSR ? '' : location.pathname
const DRAFT_KEY = 'alphabeta.lead.draft.' + storagePath
const LEAD_KEY = 'alphabeta.lead.last.' + storagePath

function store(): Storage | null {
  try {
    return typeof sessionStorage !== 'undefined' ? sessionStorage : null
  } catch {
    return null
  }
}

export function saveLeadDraft(draft: Omit<LeadDraft, 'at'> & { at?: number }): LeadDraft {
  const row: LeadDraft = { ...draft, at: draft.at ?? Date.now() }
  const s = store()
  if (s) s.setItem(DRAFT_KEY, JSON.stringify(row))
  return row
}

export function readLeadDraft(): LeadDraft | null {
  const s = store()
  if (!s) return null
  try {
    const raw = s.getItem(DRAFT_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as LeadDraft
    if (!parsed || typeof parsed.source !== 'string') return null
    return parsed
  } catch {
    return null
  }
}

export function clearLeadDraft() {
  store()?.removeItem(DRAFT_KEY)
}

export function commitLeadIntent(lead: Omit<LeadIntent, 'at'> & { at?: number }): LeadIntent | null {
  const row: LeadIntent = { ...lead, at: lead.at ?? Date.now() }
  const s = store()
  if (!s) return null
  try {
    s.setItem(LEAD_KEY, JSON.stringify(row))
    s.removeItem(DRAFT_KEY)
  } catch {return null}
  try {
    window.dispatchEvent(new CustomEvent('pandino:lead', { detail: row }))
  } catch {
    /* SSR / non-DOM */
  }
  return row
}

/** Click-to-call context for the future voice / DID layer. */
export type CallIntent = {
  service: string
  shopName: string
  shopCity: string
  page: 'service-detail'
  source: 'call'
  at: number
}

const CALL_KEY = 'alphabeta.call.last.' + storagePath

export function saveCallIntent(intent: Omit<CallIntent, 'at' | 'page' | 'source'> & { at?: number }): CallIntent {
  const row: CallIntent = {
    service: intent.service,
    shopName: intent.shopName,
    shopCity: intent.shopCity,
    page: 'service-detail',
    source: 'call',
    at: intent.at ?? Date.now(),
  }
  try {
    store()?.setItem(CALL_KEY, JSON.stringify(row))
  } catch { /* quota / private */ }
  try {
    window.dispatchEvent(new CustomEvent('pandino:call', { detail: row }))
  } catch { /* SSR / non-DOM */ }
  return row
}
