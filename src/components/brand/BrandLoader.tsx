import { AdvanceMark } from './AdvanceMark'

// Full-area loading state: the mark with its arrows pushing forward.
export function BrandLoader({ fullScreen = false }: { fullScreen?: boolean }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={`flex flex-col items-center justify-center gap-5 ${fullScreen ? 'min-h-[100dvh] bg-[#08090a]' : 'min-h-[60vh]'}`}
    >
      <div className="adv-loader-glow relative">
        <AdvanceMark animated className="relative h-20 w-20" />
      </div>
      <div className="h-1 w-24 overflow-hidden rounded-full bg-white/10">
        <div className="adv-loader-bar h-full w-1/3 rounded-full bg-[#ff2e3e]" />
      </div>
      <span className="sr-only">Loading</span>
    </div>
  )
}
