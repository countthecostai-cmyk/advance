'use client'

import { useEffect } from 'react'
import { AdvanceMark } from '@/components/brand/AdvanceMark'
import { reportClientError, isStaleCodeError, reloadOnceForStaleCode } from '@/lib/clientErrors'

// Friendly stand-in for Next's raw "Application error" screen.
export function ErrorScreen({ error, reset, where }: { error: Error & { digest?: string }; reset: () => void; where: string }) {
  useEffect(() => {
    if (isStaleCodeError(error) && reloadOnceForStaleCode()) return
    reportClientError(error, where)
  }, [error, where])

  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center gap-4 px-6 text-center">
      <AdvanceMark className="h-14 w-14" />
      <h1 className="font-display text-xl font-bold uppercase tracking-wide text-ink-900">Something went wrong</h1>
      <p className="max-w-xs text-sm text-ink-400">Your contacts and messages are safe. Tap below to try again.</p>
      <div className="flex gap-3">
        <button onClick={() => reset()} className="cut-corner border border-brand-500 bg-brand-50 px-5 py-3 text-sm font-semibold uppercase tracking-wider text-brand-600">
          Try again
        </button>
        <button onClick={() => window.location.assign('/home')} className="border border-ink-300 px-5 py-3 text-sm font-semibold uppercase tracking-wider text-ink-700">
          Home
        </button>
      </div>
    </div>
  )
}
