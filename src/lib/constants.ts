// Central place for the limits referenced throughout the app and docs.
// Per-account overrides live in `profiles` (daily_send_cap etc); these are
// the hard ceilings nobody can raise from the UI.

export const HARD_MAX_RECIPIENTS_PER_CAMPAIGN = 500
export const HARD_MAX_DAILY_SEND_CAP = 1000
// chunk_size is how many people one run of the Shortcut texts. The database
// allows 1-50; the top value, 50, means "everyone": the Shortcut gets the
// whole list (up to ONE_TAP_SEND_LIMIT) and texts each person privately, one
// after another, from a single tap. Smaller values keep the old batches for
// anyone whose phone stops partway through a long run.
export const MAX_CHUNK_SIZE = 50
export const SEND_ALL_CHUNK_SIZE = MAX_CHUNK_SIZE
export const DEFAULT_CHUNK_SIZE = SEND_ALL_CHUNK_SIZE
export const ONE_TAP_SEND_LIMIT = HARD_MAX_RECIPIENTS_PER_CAMPAIGN
export const DEFAULT_RATE_LIMIT_SECONDS = 1

// How many recipients one Shortcut run receives for a campaign's chunk_size.
export function recipientsPerRun(chunkSize: number): number {
  return chunkSize >= SEND_ALL_CHUNK_SIZE ? ONE_TAP_SEND_LIMIT : Math.max(1, chunkSize)
}
export const SHORTCUT_SESSION_TTL_HOURS = 6
export const CAMPAIGN_NAME_MAX_LENGTH = 120
export const MESSAGE_TEMPLATE_MAX_LENGTH = 1000
export const CONTACT_NOTES_MAX_LENGTH = 2000
export const CSV_IMPORT_MAX_ROWS = 5000

export const SHORTCUT_NAME = process.env.NEXT_PUBLIC_SHORTCUT_NAME || 'Advance Sender'

// Optional: a shareable iCloud link (from Shortcuts app → Share → Copy iCloud
// Link) to a pre-built copy of the Advance Sender Shortcut. When this is set,
// onboarding shows one "Get Shortcut" button that installs the whole thing in
// one tap instead of walking the person through building it action-by-action.
// This link can ONLY be produced by actually building the Shortcut once
// inside Apple's own Shortcuts app on a real iPhone and sharing it — there is
// no way to generate or fake a valid .shortcut/iCloud link from code. Until
// someone does that one-time step and this env var is set, onboarding falls
// back to the manual build guide at /docs/shortcut.
export const SHORTCUT_ICLOUD_LINK = process.env.NEXT_PUBLIC_SHORTCUT_ICLOUD_LINK || null

export const PERSONALIZATION_TOKENS = ['{{first_name}}', '{{last_name}}'] as const
