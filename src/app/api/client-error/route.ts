import { NextRequest, NextResponse } from 'next/server'

// Crash reports from the app (no names, numbers or message text; see lib/clientErrors).
// They land in the server logs so a crash on someone's phone can be traced.
export async function POST(request: NextRequest) {
  const raw = await request.text().catch(() => '')
  if (raw.length > 4000) return NextResponse.json({ ok: false }, { status: 413 })
  let data: Record<string, unknown> = {}
  try {
    data = JSON.parse(raw)
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 })
  }
  const pick = (k: string, n: number) => String(data[k] ?? '').slice(0, n)
  console.error('[client-error]', JSON.stringify({
    where: pick('where', 40), name: pick('name', 80), message: pick('message', 300), digest: pick('digest', 40),
    path: pick('path', 120), ua: pick('ua', 160), stack: pick('stack', 1200),
  }))
  return NextResponse.json({ ok: true })
}
