export const APP_VERSION = __APP_VERSION__
export const BUILD_TIME = __BUILD_TIME__
export const COMMIT_SHA = __COMMIT_SHA__

export function ClubBrand({ onAssistant, assistantEnabled = true }) {
  return (
    <button type="button" className={`club-brand${assistantEnabled ? '' : ' assistant-disabled'}`} onClick={assistantEnabled ? (onAssistant || (() => window.dispatchEvent(new Event('simkoll-assistant-open')))) : undefined} aria-label={assistantEnabled ? 'Öppna Simkoll-assistenten' : 'Simkoll-assistenten är avstängd'}>
      <Logo compact />
      <span>Sundsvalls Simsällskap</span>
    </button>
  )
}

export function Logo({ compact = false }) {
  return (
    <div className={`logo ${compact ? 'compact' : ''}`}>
      <span className="logo-mark">≈</span>
      <span>SIMKOLL</span>
    </div>
  )
}
