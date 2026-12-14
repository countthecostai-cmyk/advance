'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

const SUPPORT_EMAIL = 'countthecostai@gmail.com'

// Per-member actions in a group's member list (App Store Review Guideline
// 1.2): anyone can report a member, and the group's leader or an org admin
// can remove them from the group.
export function MemberActions({
  groupId,
  groupName,
  memberId,
  memberName,
  canRemove,
}: {
  groupId: string
  groupName: string
  memberId: string
  memberName: string
  canRemove: boolean
}) {
  const router = useRouter()
  const [confirming, setConfirming] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function remove() {
    setLoading(true)
    setError(null)
    const res = await fetch(`/api/community/groups/${groupId}/members/${memberId}`, { method: 'DELETE' })
    setLoading(false)
    if (!res.ok) {
      const body = await res.json().catch(() => ({}))
      setError(body.error || 'Could not remove them. Please try again.')
      return
    }
    setConfirming(false)
    router.refresh()
  }

  const reportHref = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(
    `Report a member: ${memberName}`,
  )}&body=${encodeURIComponent(
    `Group: ${groupName}\nGroup ID: ${groupId}\nMember: ${memberName}\nMember ID: ${memberId}\n\nWhat happened?\n\n`,
  )}`

  if (confirming) {
    return (
      <div className="flex flex-col items-end gap-1">
        <div className="flex gap-3 text-xs font-medium">
          <button type="button" className="text-red-400 underline" onClick={remove} disabled={loading}>
            {loading ? 'Removing…' : `Remove ${memberName}`}
          </button>
          <button type="button" className="text-ink-400 underline" onClick={() => setConfirming(false)} disabled={loading}>
            Cancel
          </button>
        </div>
        {error && <p className="text-xs text-red-400">{error}</p>}
      </div>
    )
  }

  return (
    <div className="flex gap-3 text-xs font-medium text-ink-400">
      <a href={reportHref} className="underline">
        Report
      </a>
      {canRemove && (
        <button type="button" className="underline" onClick={() => setConfirming(true)}>
          Remove
        </button>
      )}
    </div>
  )
}
