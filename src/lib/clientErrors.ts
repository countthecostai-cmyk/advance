'use client'

// Reports crashes without any personal data: only the error's type, a cut-down
// message with digits and quoted text removed, the page path without its query,
// and the top of the stack (file names and line numbers).
export function reportClientError(error: unknown, where: string) {
  try {
    const e = error as { name?: string; message?: string; stack?: string; digest?: string }
    const scrub = (s: string) => s.replace(/["'“”‘’][^"'“”‘’]{0,200}["'“”‘’]/g, '"…"').replace(/\d{5,}/g, '#').slice(0, 300)
    const payload = {
      where,
      name: e?.name || 'Error',
      message: scrub(String(e?.message || '')),
      digest: e?.digest || null,
      stack: scrub(String(e?.stack || '').split('\n').slice(0, 6).join('\n')),
      path: window.location.pathname.replace(/[0-9a-f]{8}-[0-9a-f-]{27,}/gi, ':id'),
      ua: navigator.userAgent.slice(0, 160),
    }
    const body = JSON.stringify(payload)
    if (navigator.sendBeacon) navigator.sendBeacon('/api/client-error', new Blob([body], { type: 'application/json' }))
    else fetch('/api/client-error', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true }).catch(() => {})
  } catch {
    /* never let reporting itself crash */
  }
}

// A new version went live while the app was open, so the old screen's files are gone.
export function isStaleCodeError(error: unknown) {
  const e = error as { name?: string; message?: string }
  const text = `${e?.name || ''} ${e?.message || ''}`
  return /ChunkLoadError|Loading chunk|Loading CSS chunk|Failed to fetch dynamically imported module|Importing a module script failed|Failed to find Server Action/i.test(text)
}

// Reload once to pick up the new version; never loop.
export function reloadOnceForStaleCode() {
  try {
    const key = 'adv-stale-reload'
    const last = Number(sessionStorage.getItem(key) || 0)
    if (Date.now() - last < 30000) return false
    sessionStorage.setItem(key, String(Date.now()))
    window.location.reload()
    return true
  } catch {
    return false
  }
}

// A button's request failed (no personal data: just which action and the status).
export function reportActionFailure(action: string, status: number, error?: unknown) {
  reportClientError({ name: 'ActionFailed', message: `${action} status ${status} ${(error as Error | undefined)?.name || ''}`.trim() }, 'action')
}
