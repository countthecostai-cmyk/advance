'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { AdvanceMark } from '@/components/brand/AdvanceMark'
import { BrandLoader } from '@/components/brand/BrandLoader'

// No form. No name, no phone number, no email, no password — landing here
// IS signing up. An account is created the instant the page loads and the
// person is dropped straight into the app. A name and sending number can be
// added later from Settings (needed there before Sending with Apple
// Messages actually works, but not before someone can look around).
export default function SignupPage() {
  const router = useRouter()
  const [error, setError] = useState<string | null>(null)
  const started = useRef(false)

  useEffect(() => {
    if (started.current) return
    started.current = true

    async function start() {
      const res = await fetch('/api/auth/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      })

      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        setError(body.error || 'Something went wrong getting you set up.')
        return
      }

      // Send people back to where they were headed (the middleware puts it
      // in ?next=) instead of always dumping them on Home. Only same-site
      // paths are allowed so this can't be used as an open redirect.
      const next = new URLSearchParams(window.location.search).get('next')
      const safeNext = next && next.startsWith('/') && !next.startsWith('//') && !next.includes('\\') ? next : '/home'
      router.replace(safeNext)
      router.refresh()
    }

    start()
  }, [router])

  // Same mark and bar as the app's opening screen, so first launch reads as one smooth animation.
  if (!error) return <BrandLoader fullScreen />

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center gap-4 overflow-hidden bg-[#08090a] px-6 text-center safe-top safe-bottom">
      <AdvanceMark className="h-16 w-16" />
      <p className="max-w-xs text-sm font-medium text-red-400">{error}</p>
      <button onClick={() => window.location.reload()} className="mono-label text-[11px] text-brand-600">
        Try again
      </button>
    </div>
  )
}
