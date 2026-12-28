'use client'

import Link from 'next/link'
import { agoLabel, timeLabel, type CheckTime, type PhoneState } from '@/lib/scheduleTimes'

// Plain words on whether scheduled texts will really go out.
export function PhoneStatus({ state, lastChecked, times }: { state: PhoneState | 'loading'; lastChecked: string | null; times: CheckTime[] }) {
  if (state === 'loading') return null
  if (state === 'ok') {
    const list = times.map((t) => {
      const d = new Date()
      d.setHours(Math.floor(t.minutes / 60), t.minutes % 60, 0, 0)
      return timeLabel(d)
    })
    return (
      <div className="mb-4 border border-emerald-800 bg-emerald-950/40 p-3 text-sm text-emerald-300">
        Your iPhone is checking for scheduled texts{lastChecked ? ` (last ${agoLabel(lastChecked)})` : ''}.
        {list.length ? ` It checks around ${list.join(', ')}.` : ''} Keep it on and connected.
      </div>
    )
  }
  return (
    <div className="mb-4 border border-amber-700 bg-amber-950/40 p-3 text-sm text-amber-200">
      <p className="font-semibold">
        {state === 'never' ? 'Your iPhone isn’t set up to send scheduled texts yet.' : `Your iPhone hasn’t checked in since ${agoLabel(lastChecked!)}.`}
      </p>
      <p className="mt-1">
        {state === 'never'
          ? 'Scheduled texts won’t go out until you finish the one-time setup.'
          : 'Scheduled texts won’t go out until it checks again. Make sure it’s on and the setup is still turned on.'}
      </p>
      <Link href="/auto-send" className="mt-2 inline-block font-semibold text-amber-100 underline">
        {state === 'never' ? 'Set it up (about 2 minutes)' : 'Check the setup'}
      </Link>
    </div>
  )
}
