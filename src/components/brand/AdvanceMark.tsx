// The Signal Ink mark (crimson message bubble, two forward arrows) without
// the app-icon tile. Used by the loading screens so they match the icon.
export function AdvanceMark({ className = '', animated = false }: { className?: string; animated?: boolean }) {
  return (
    <svg viewBox="200 224 624 614" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="adv-red" gradientUnits="userSpaceOnUse" x1="0" y1="236" x2="0" y2="826">
          <stop offset="0" stopColor="#FF4C5A" />
          <stop offset="1" stopColor="#C9102A" />
        </linearGradient>
      </defs>
      <g fill="url(#adv-red)">
        <rect x="212" y="236" width="600" height="460" rx="160" />
        <path d="M306 600 Q300 760 244 826 Q392 800 480 680 Z" />
      </g>
      <g fill="none" strokeWidth="76" strokeLinecap="round" strokeLinejoin="round">
        <polyline className={animated ? 'adv-chev adv-chev-1' : ''} points="402,372 516,466 402,560" stroke="#FFFFFF" />
        <polyline className={animated ? 'adv-chev adv-chev-2' : ''} points="548,372 662,466 548,560" stroke="#FFC2C8" />
      </g>
    </svg>
  )
}
