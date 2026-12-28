'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/Button'
import { Textarea } from '@/components/ui/Input'
import { PhoneStatus } from '@/components/schedule/PhoneStatus'
import { usePhoneChecks } from '@/components/schedule/usePhoneChecks'
import { dayTimeLabel, nextCheckAfter, quickPicks, toLocalInput } from '@/lib/scheduleTimes'
import { HARD_MAX_RECIPIENTS_PER_CAMPAIGN, MESSAGE_TEMPLATE_MAX_LENGTH, SEND_ALL_CHUNK_SIZE } from '@/lib/constants'

type Group = { id: string; name: string; member_count?: number }
type Contact = { id: string; opted_out?: boolean }

// One screen: who, what, when.
export default function ScheduleTextPage() {
  const router = useRouter()
  const { state, lastChecked, times } = usePhoneChecks()

  const [contacts, setContacts] = useState<Contact[] | null>(null)
  const [groups, setGroups] = useState<Group[]>([])
  const [who, setWho] = useState<string>('all') // 'all' | 'test' | group id
  const [message, setMessage] = useState('')
  const [when, setWhen] = useState<Date | null>(null)
  const [custom, setCustom] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    fetch('/api/contacts?opted_out=false')
      .then((r) => r.json())
      .then((d) => setContacts(d.contacts || []))
      .catch(() => setContacts([]))
    fetch('/api/groups')
      .then((r) => r.json())
      .then((d) => setGroups(d.groups || []))
      .catch(() => {})
  }, [])

  const picks = useMemo(() => quickPicks(times), [times])
  const sendsAt = when ? nextCheckAfter(when, times) : null
  const group = groups.find((g) => g.id === who)
  const count = who === 'all' ? contacts?.length ?? 0 : who === 'test' ? 1 : group?.member_count ?? 0
  const tooMany = who === 'all' && count > HARD_MAX_RECIPIENTS_PER_CAMPAIGN

  function pickCustom(value: string) {
    setCustom(value)
    const d = value ? new Date(value) : null
    setWhen(d && !isNaN(d.getTime()) ? d : null)
  }

  async function save() {
    setError(null)
    if (!message.trim()) return setError('Type your message first.')
    if (!when) return setError('Pick when it should go out.')
    if (when.getTime() < Date.now() + 60_000) return setError('That time has already passed. Pick a later time.')
    if (who !== 'test' && count === 0) return setError(who === 'all' ? 'Add some contacts first.' : 'That list has no one in it yet.')
    if (tooMany) return setError(`Advance sends to up to ${HARD_MAX_RECIPIENTS_PER_CAMPAIGN} people at a time. Pick a list instead.`)

    setSaving(true)
    const res = await fetch('/api/campaigns', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: `${who === 'test' ? 'Test' : group?.name || 'Everyone'} · ${dayTimeLabel(when)}`.slice(0, 120),
        message_template: message,
        contact_ids: who === 'all' ? (contacts || []).map((c) => c.id) : [],
        group_ids: group ? [group.id] : [],
        is_test_mode: who === 'test',
        scheduled_at: when.toISOString(),
        include_opt_out_footer: true,
        chunk_size: SEND_ALL_CHUNK_SIZE,
      }),
    })
    setSaving(false)
    if (!res.ok) {
      const body = await res.json().catch(() => ({}))
      setError(body.error || 'Could not schedule this text.')
      return
    }
    router.push('/scheduled?saved=1')
  }

  return (
    <div className="px-4 pb-8 pt-4">
      <button onClick={() => router.back()} className="mono-label mb-3 text-[11px] text-brand-600">
        ← Back
      </button>
      <h1 className="font-display text-2xl font-bold uppercase tracking-wide text-ink-900">Schedule a text</h1>
      <p className="mb-4 mt-1 text-sm text-ink-400">Write it now and your iPhone sends it from your own number later.</p>

      <PhoneStatus state={state} lastChecked={lastChecked} times={times} />

      <p className="mono-label mb-2 text-[10.5px] text-ink-500">Who</p>
      <div className="mb-5 flex flex-wrap gap-2">
        <Chip active={who === 'all'} onClick={() => setWho('all')}>
          Everyone{contacts ? ` · ${contacts.length}` : ''}
        </Chip>
        {groups.map((g) => (
          <Chip key={g.id} active={who === g.id} onClick={() => setWho(g.id)}>
            {g.name} · {g.member_count ?? 0}
          </Chip>
        ))}
        <Chip active={who === 'test'} onClick={() => setWho('test')}>
          Just me (test)
        </Chip>
      </div>

      <Textarea
        label="Message"
        value={message}
        onChange={(e) => setMessage(e.target.value)}
        rows={5}
        maxLength={MESSAGE_TEMPLATE_MAX_LENGTH}
        placeholder="Hi {{first_name}}, service starts at 10 AM this Sunday. See you there!"
      />
      <p className="mb-5 mt-1 text-xs text-ink-400">
        {'{{first_name}}'} becomes each person’s first name. A short “Reply STOP to opt out” line is added for you.
      </p>

      <p className="mono-label mb-2 text-[10.5px] text-ink-500">When</p>
      <div className="mb-3 flex flex-wrap gap-2">
        {picks.map((p) => (
          <Chip
            key={p.label}
            active={!!when && when.getTime() === p.at.getTime() && !custom}
            onClick={() => {
              setCustom('')
              setWhen(p.at)
            }}
          >
            {p.label}
          </Chip>
        ))}
      </div>
      <label className="mb-1 block text-xs text-ink-400" htmlFor="custom-time">
        Or pick a day and time
      </label>
      <input
        id="custom-time"
        type="datetime-local"
        value={custom}
        min={toLocalInput(new Date())}
        onChange={(e) => pickCustom(e.target.value)}
        className="tap-target mb-2 h-12 w-full border border-ink-300 bg-ink-100 px-4 text-ink-900 focus:border-brand-500 focus:outline-none"
      />
      {when && (
        <p className="mb-5 text-sm text-ink-600">
          {sendsAt && Math.abs(sendsAt.getTime() - when.getTime()) > 60_000
            ? `Your iPhone checks next at ${dayTimeLabel(sendsAt)}, so it goes out then.`
            : sendsAt
              ? `Goes out ${dayTimeLabel(when)}.`
              : `Goes out at your iPhone’s first check after ${dayTimeLabel(when)}.`}
        </p>
      )}

      {who !== 'test' && count > 0 && (
        <p className="mb-3 text-xs text-ink-400">
          Goes to {count} {count === 1 ? 'person' : 'people'}. Anyone who has opted out is skipped.
        </p>
      )}
      {error && <p className="mb-3 text-sm font-medium text-red-400">{error}</p>}

      <Button fullWidth loading={saving} onClick={save} disabled={tooMany}>
        Schedule text
      </Button>
    </div>
  )
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`tap-target border px-3 py-2 text-[12px] font-semibold ${
        active ? 'border-brand-500 bg-brand-50 text-brand-600' : 'border-ink-300 bg-ink-100 text-ink-700'
      }`}
    >
      {children}
    </button>
  )
}
