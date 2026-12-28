'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/Button'
import { reportActionFailure } from '@/lib/clientErrors'

export function JoinButton({ groupId, label }: { groupId: string; label: string }) {
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function join() {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch(`/api/community/groups/${groupId}/join`, { method: 'POST' })
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        setError(body.error || 'Could not join. Please try again.')
        reportActionFailure('group.join', res.status)
        return
      }
      router.refresh()
    } catch (e) {
      setError('No connection. Check your signal and try again.')
      reportActionFailure('group.join', 0, e)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <Button size="sm" onClick={join} loading={loading}>
        {label}
      </Button>
      {error && <p className="max-w-[10rem] text-right text-xs text-red-400">{error}</p>}
    </div>
  )
}
