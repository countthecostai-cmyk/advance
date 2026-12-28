'use client'

import { ErrorScreen } from '@/components/system/ErrorScreen'

export default function RootError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="min-h-screen bg-[#08090a]">
      <ErrorScreen error={error} reset={reset} where="root" />
    </div>
  )
}
