'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Button, ButtonLink } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Textarea } from '@/components/ui/Input'
import { PhoneStatus } from '@/components/schedule/PhoneStatus'
import { usePhoneChecks } from '@/components/schedule/usePhoneChecks'
import { dayTimeLabel, nextCheckAfter, toLocalInput } from '@/lib/scheduleTimes'

type Scheduled = {
  id: string
  name: string
  message_template: string
  scheduled_at: string
  recipient_count: number
  is_test_mode: boolean
  status: string
}

// Everything waiting to go out, with change and cancel.
export default function ScheduledPage() {
  const router = useRouter()
  const [justSaved, setJustSaved] = useState(false)
  const { state, lastChecked, times } = usePhoneChecks()
  const [items, setItems] = useState<Scheduled[] | null>(null)
  const [editing, setEditing] = useState<string | null>(null)
  const [draftMessage, setDraftMessage] = useState('')
  const [draftTime, setDraftTime] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async () => {
    const res = await fetch('/api/campaigns')
    const d = await res.json().catch(() => ({}))
    const list = ((d.campaigns || []) as Scheduled[])
      .filter((c) => c.status === 'ready' && c.scheduled_at)
      .sort((a, b) => a.scheduled_at.localeCompare(b.scheduled_at))
    setItems(list)
  }, [])

  useEffect(() => {
    setJustSaved(new URLSearchParams(window.location.search).has('saved'))
    load()
  }, [load])

  function startEdit(c: Scheduled) {
    setError(null)
    setEditing(c.id)
    setDraftMessage(c.message_template)
    setDraftTime(toLocalInput(new Date(c.scheduled_at)))
  }

  async function saveEdit(c: Scheduled) {
    const when = new Date(draftTime)
    if (!draftMessage.trim()) return setError('The message can’t be empty.')
    if (isNaN(when.getTime()) || when.getTime() < Date.now() + 60_000) return setError('Pick a time that hasn’t passed yet.')
    setBusy(true)
    setError(null)
    const res = await fetch(`/api/campaigns/${c.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...(draftMessage !== c.message_template ? { message_template: draftMessage } : {}),
        scheduled_at: when.toISOString(),
      }),
    })
    setBusy(false)
    if (!res.ok) {
      const body = await res.json().catch(() => ({}))
      setError(body.error || 'Could not save the change.')
      await load()
      return
    }
    setEditing(null)
    await load()
  }

  async function cancel(c: Scheduled) {
    if (!confirm('Cancel this scheduled text? It won’t be sent.')) return
    setBusy(true)
    setError(null)
    const res = await fetch(`/api/campaigns/${c.id}`, { method: 'DELETE' })
    setBusy(false)
    if (!res.ok) {
      const body = await res.json().catch(() => ({}))
      setError(body.error || 'Could not cancel it. It may already be sending.')
    }
    await load()
  }

  return (
    <div className="px-4 pb-8 pt-4">
      <button onClick={() => router.back()} className="mono-label mb-3 text-[11px] text-brand-600">
        ← Back
      </button>
      <div className="mb-4 flex items-center justify-between gap-3">
        <h1 className="font-display text-2xl font-bold uppercase tracking-wide text-ink-900">Scheduled</h1>
        <ButtonLink href="/schedule" size="sm">
          Schedule a text
        </ButtonLink>
      </div>

      {justSaved && items && items.length > 0 && <p className="mb-3 text-sm text-emerald-400">Scheduled. It’s on the list below.</p>}

      <PhoneStatus state={state} lastChecked={lastChecked} times={times} />
      {error && <p className="mb-3 text-sm font-medium text-red-400">{error}</p>}

      {items === null ? null : items.length === 0 ? (
        <Card className="text-center">
          <p className="text-sm text-ink-600">Nothing scheduled yet.</p>
          <Link href="/schedule" className="mt-2 inline-block text-sm font-semibold text-brand-600">
            Schedule a text
          </Link>
        </Card>
      ) : (
        <div className="flex flex-col gap-3">
          {items.map((c) => {
            const when = new Date(c.scheduled_at)
            const sendsAt = nextCheckAfter(when, times)
            const overdue = when.getTime() < Date.now()
            return (
              <Card key={c.id}>
                {editing === c.id ? (
                  <div className="flex flex-col gap-3">
                    <Textarea label="Message" value={draftMessage} onChange={(e) => setDraftMessage(e.target.value)} rows={4} />
                    <input
                      type="datetime-local"
                      value={draftTime}
                      min={toLocalInput(new Date())}
                      onChange={(e) => setDraftTime(e.target.value)}
                      className="tap-target h-12 w-full border border-ink-300 bg-ink-100 px-4 text-ink-900"
                    />
                    <div className="flex gap-2">
                      <Button size="sm" loading={busy} onClick={() => saveEdit(c)}>
                        Save
                      </Button>
                      <Button size="sm" variant="secondary" onClick={() => setEditing(null)}>
                        Back
                      </Button>
                    </div>
                  </div>
                ) : (
                  <>
                    <p className="text-sm font-semibold text-ink-900">{dayTimeLabel(when)}</p>
                    <p className="text-xs text-ink-400">
                      {c.is_test_mode
                        ? 'Test to your own phone'
                        : `To ${c.recipient_count} ${c.recipient_count === 1 ? 'person' : 'people'}`}
                      {overdue
                        ? ' · waiting for your iPhone to check'
                        : sendsAt && Math.abs(sendsAt.getTime() - when.getTime()) > 60_000
                          ? ` · goes out at ${dayTimeLabel(sendsAt)}`
                          : ''}
                    </p>
                    <p className="mt-2 line-clamp-3 whitespace-pre-wrap text-sm text-ink-700">{c.message_template}</p>
                    <div className="mt-3 flex gap-2">
                      <Button size="sm" variant="secondary" onClick={() => startEdit(c)} disabled={busy}>
                        Change
                      </Button>
                      <Button size="sm" variant="danger" onClick={() => cancel(c)} disabled={busy}>
                        Cancel text
                      </Button>
                    </div>
                  </>
                )}
              </Card>
            )
          })}
        </div>
      )}
    </div>
  )
}
