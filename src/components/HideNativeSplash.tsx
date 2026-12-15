'use client'

import { useEffect } from 'react'

// In the iPhone app the launch screen stays up until the live site has
// painted, then fades out, so there is no blank flash in between.
export function HideNativeSplash() {
  useEffect(() => {
    import('@capacitor/core')
      .then(({ Capacitor }) => {
        if (!Capacitor.isNativePlatform()) return
        return import('@capacitor/splash-screen').then(({ SplashScreen }) =>
          SplashScreen.hide({ fadeOutDuration: 250 }),
        )
      })
      .catch(() => {})
  }, [])
  return null
}
