'use client'

import { useEffect } from 'react'

// Advance no longer uses a service worker (see public/sw.js). This removes one
// left over from an earlier version, along with its caches, without reloading
// the page.
export function ServiceWorkerCleanup() {
  useEffect(() => {
    if (typeof window === 'undefined') return
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker
        .getRegistrations()
        .then((regs) => Promise.all(regs.map((r) => r.unregister())))
        .catch(() => {})
    }
    if ('caches' in window) {
      caches
        .keys()
        .then((keys) => Promise.all(keys.filter((k) => k.startsWith('advance-')).map((k) => caches.delete(k))))
        .catch(() => {})
    }
  }, [])

  return null
}
