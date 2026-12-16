export type HoursRow = { day?: string; open?: string; close?: string; closed?: boolean }

const DAYS = ['lun', 'mar', 'mer', 'gio', 'ven', 'sab', 'dom']
const DAYS_EN = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']
const SHOP_TIME_ZONE = 'Europe/Rome'

const dayIndex = (label: string) => {
  const key = label.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase().slice(0, 3)
  const i = DAYS.indexOf(key)
  return i >= 0 ? i : DAYS_EN.indexOf(key)
}
const minutes = (value?: string) => {
  const m = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec((value || '').trim())
  return m ? +m[1] * 60 + +m[2] : -1
}
const zone = (name?: string) => {
  try { new Intl.DateTimeFormat('en-GB', { timeZone: name }); return name || SHOP_TIME_ZONE } catch { return SHOP_TIME_ZONE }
}

/** true/false from the configured rows, evaluated in the shop's time zone; null when no row is usable. */
export function openStatus(rows: HoursRow[] | undefined, now = new Date(), timeZone?: string): boolean | null {
  const parsed = (rows || []).flatMap(row => {
    const [first, last = first] = (row.day || '').split(/\s*[-–—]\s*/).map(dayIndex)
    const from = minutes(row.open), to = minutes(row.close)
    if (first < 0 || last < 0) return []
    if (row.closed) return [{ first, last, from: 0, to: 0 }]
    return from >= 0 && to > from ? [{ first, last, from, to }] : []
  })
  if (!parsed.length) return null
  const t = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: zone(timeZone), weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(now).map(p => [p.type, p.value]))
  const day = DAYS_EN.indexOf(String(t.weekday).toLowerCase().slice(0, 3)), time = +t.hour * 60 + +t.minute
  return parsed.some(r => (r.first <= r.last ? day >= r.first && day <= r.last : day >= r.first || day <= r.last) && time >= r.from && time < r.to)
}

/** Rows from saved free text such as "Lun–Ven 09:00–18:30⏎Sab 09:00–12:30 | Dom chiuso"; unreadable lines are skipped. */
export function textRows(text?: string): HoursRow[] {
  return (text || '').split(/\n|·|\||<br\s*\/?>/i).flatMap(line => {
    const m = /^(\p{L}+(?:\s*[-–—]\s*\p{L}+)?)\.?:?\s+(?:(\d{1,2}:\d{2})\s*[-–—]\s*(\d{1,2}:\d{2})|(chiuso|closed))$/iu.exec(line.trim())
    return m ? [m[4] ? { day: m[1], closed: true } : { day: m[1], open: m[2], close: m[3] }] : []
  })
}
