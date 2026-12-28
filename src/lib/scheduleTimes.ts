// Works out when a person's iPhone actually checks for scheduled texts, from
// the times it has checked in before, and turns that into honest quick picks.

export type CheckTime = { minutes: number } // minutes after local midnight

const DAY = 24 * 60

// Group past check-ins (ISO strings) by local time of day, rounded to 15 minutes.
// A time counts once it has been seen on two or more days.
export function learnCheckTimes(recent: string[]): CheckTime[] {
  const days = new Map<number, Set<string>>()
  for (const iso of recent) {
    const d = new Date(iso)
    if (isNaN(d.getTime())) continue
    const m = Math.round((d.getHours() * 60 + d.getMinutes()) / 15) * 15 % DAY
    const set = days.get(m) ?? new Set<string>()
    set.add(d.toDateString())
    days.set(m, set)
  }
  return Array.from(days.entries())
    .filter(([, s]) => s.size >= 2)
    .map(([minutes]) => ({ minutes }))
    .sort((a, b) => a.minutes - b.minutes)
}

// The first check at or after `when`, within the next 8 days.
export function nextCheckAfter(when: Date, times: CheckTime[]): Date | null {
  if (!times.length) return null
  for (let dayOffset = 0; dayOffset < 8; dayOffset++) {
    for (const t of times) {
      const c = new Date(when)
      c.setDate(c.getDate() + dayOffset)
      c.setHours(Math.floor(t.minutes / 60), t.minutes % 60, 0, 0)
      if (c.getTime() >= when.getTime() - 60_000) return c
    }
  }
  return null
}

export type QuickPick = { label: string; at: Date }

function at(base: Date, dayOffset: number, minutes: number) {
  const d = new Date(base)
  d.setDate(d.getDate() + dayOffset)
  d.setHours(Math.floor(minutes / 60), minutes % 60, 0, 0)
  return d
}

export function timeLabel(d: Date) {
  return d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
}

export function dayTimeLabel(d: Date, now = new Date()) {
  const today = new Date(now)
  today.setHours(0, 0, 0, 0)
  const diff = Math.round((new Date(d).setHours(0, 0, 0, 0) - today.getTime()) / 86400000)
  const day = diff === 0 ? 'Today' : diff === 1 ? 'Tomorrow' : d.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })
  return `${day} at ${timeLabel(d)}`
}

// Quick picks land exactly on the phone's check times when they are known, so the
// time shown is the time the text goes out. Otherwise, common times.
export function quickPicks(times: CheckTime[], now = new Date()): QuickPick[] {
  const minutesList = times.length ? times.map((t) => t.minutes) : [9 * 60, 12 * 60, 18 * 60]
  const picks: QuickPick[] = []
  const soonest = new Date(now.getTime() + 10 * 60_000)
  // Later today, then tomorrow, then the coming Sunday morning.
  for (const m of minutesList) {
    const d = at(now, 0, m)
    if (d > soonest) picks.push({ label: `Today ${timeLabel(d)}`, at: d })
  }
  for (const m of minutesList) {
    const d = at(now, 1, m)
    picks.push({ label: `Tomorrow ${timeLabel(d)}`, at: d })
  }
  const sundayOffset = ((7 - now.getDay()) % 7) || 7
  if (sundayOffset > 1) {
    const m = minutesList.find((x) => x >= 8 * 60) ?? minutesList[0] ?? 9 * 60
    const d = at(now, sundayOffset, m)
    picks.push({ label: `Sunday ${timeLabel(d)}`, at: d })
  }
  return picks.slice(0, 5)
}

export type PhoneState = 'never' | 'ok' | 'stale'

// "stale": no check-in for over a day, so scheduled texts would not go out.
export function phoneState(lastChecked: string | null, now = new Date()): PhoneState {
  if (!lastChecked) return 'never'
  return now.getTime() - new Date(lastChecked).getTime() > 26 * 3600_000 ? 'stale' : 'ok'
}

export function agoLabel(iso: string, now = new Date()) {
  const mins = Math.max(0, Math.round((now.getTime() - new Date(iso).getTime()) / 60000))
  if (mins < 60) return `${mins} minute${mins === 1 ? '' : 's'} ago`
  const hrs = Math.round(mins / 60)
  if (hrs < 48) return `${hrs} hour${hrs === 1 ? '' : 's'} ago`
  return `${Math.round(hrs / 24)} days ago`
}

// datetime-local input value in the person's own time zone.
export function toLocalInput(d: Date) {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}
