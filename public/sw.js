// Advance service worker: retired Dec 29, 2026.
//
// The old worker answered any failed page load with a cached "You're offline"
// page (even when the phone was online) and cached signed-in pages like /home.
// It also never ran inside the iPhone app. This version removes itself: it
// takes over from the old worker, deletes every cache it made, and
// unregisters. It has no fetch handler, so every request goes straight to the
// network. Keep this file in place for a while so phones holding the old
// worker pick this one up and clean themselves.

self.addEventListener('install', () => {
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys()
      await Promise.all(keys.filter((k) => k.startsWith('advance-')).map((k) => caches.delete(k)))
      await self.registration.unregister()
    })()
  )
})
