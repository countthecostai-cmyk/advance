'use client'

import { useEffect, useState } from 'react'
import { learnCheckTimes, phoneState, type CheckTime, type PhoneState } from '@/lib/scheduleTimes'

export function usePhoneChecks() {
  const [lastChecked, setLastChecked] = useState<string | null>(null)
  const [times, setTimes] = useState<CheckTime[]>([])
  const [state, setState] = useState<PhoneState | 'loading'>('loading')

  useEffect(() => {
    let alive = true
    fetch('/api/schedule-link')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!alive || !d) return
        setLastChecked(d.last_checked_at ?? null)
        setTimes(learnCheckTimes(d.recent_checks ?? []))
        setState(phoneState(d.last_checked_at ?? null))
      })
      .catch(() => alive && setState('never'))
    return () => {
      alive = false
    }
  }, [])

  return { lastChecked, times, state }
}
