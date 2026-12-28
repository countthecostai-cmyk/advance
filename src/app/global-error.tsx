'use client'

import { useEffect } from 'react'
import { reportClientError, isStaleCodeError, reloadOnceForStaleCode } from '@/lib/clientErrors'

// Last resort when even the root layout fails. Plain markup, no app styles.
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    if (isStaleCodeError(error) && reloadOnceForStaleCode()) return
    reportClientError(error, 'global')
  }, [error])
  return (
    <html lang="en">
      <body style={{ margin: 0, minHeight: '100vh', background: '#08090a', color: '#f4f4f5', fontFamily: 'system-ui, sans-serif', display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center', padding: 24 }}>
        <div>
          <h1 style={{ fontSize: 20, marginBottom: 8 }}>Something went wrong</h1>
          <p style={{ color: '#a1a1aa', fontSize: 14, marginBottom: 20 }}>Your contacts and messages are safe.</p>
          <button onClick={() => reset()} style={{ background: '#ff2e3e', color: '#fff', border: 0, padding: '12px 20px', fontWeight: 600, borderRadius: 6 }}>Try again</button>
        </div>
      </body>
    </html>
  )
}
