'use client'

import { useEffect, useState } from 'react'

// Only an old copy of the retired service worker could send someone here, but
// keep the page useful: say "offline" only when the phone really is, offer a
// way back, and return by itself once the connection is back.
export default function OfflinePage() {
  const [online, setOnline] = useState(true)

  useEffect(() => {
    const goHome = () => window.location.replace('/home')
    setOnline(navigator.onLine)
    const onOnline = () => goHome()
    const onOffline = () => setOnline(false)
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    // Online but landed here anyway: try once more quietly.
    const t = navigator.onLine ? window.setTimeout(goHome, 1500) : undefined
    return () => {
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
      if (t) window.clearTimeout(t)
    }
  }, [])

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-3 bg-black px-6 text-center text-white safe-top safe-bottom">
      <h1 className="text-xl font-semibold">{online ? "Couldn't load Advance" : "You're offline"}</h1>
      <p className="max-w-xs text-sm text-ink-300">
        {online
          ? 'Trying again now.'
          : 'Advance needs a connection. It will come back by itself once you are online.'}
      </p>
      <button
        type="button"
        onClick={() => window.location.replace('/home')}
        className="mt-2 cut-corner border border-brand-500 bg-brand-50 px-5 py-3 text-sm font-semibold uppercase tracking-wider text-brand-600"
      >
        Try again
      </button>
    </main>
  )
}
