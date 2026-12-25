import { lazy, Suspense } from 'react'
import './seasonal-banner.css'
import './new-year-theme.css'
import './january-theme.css'

// A scene downloads only when chosen. Losing the decoration on a slow
// connection must never block the swimmer's check-in.
const noScene = () => ({ default: () => null })
const scenes = {
  'new-year': lazy(() => import('./new-year-scene.jsx').catch(noScene)),
  january: lazy(() => import('./january-scene.jsx').catch(noScene)),
}

export default function SeasonalBanner({ theme, animate, preview = false, enabled = true }) {
  const Scene = Object.hasOwn(scenes, theme) && scenes[theme]
  if (!Scene) return null
  const banner = <div className={`seasonal-banner ${theme}-banner`} aria-hidden="true">
    <Suspense fallback={null}><Scene animate={enabled && animate} /></Suspense>
  </div>
  if (!preview) return banner
  return <div className="seasonal-preview">
    {banner}
    <small>{enabled ? 'Förhandsvisning av simmarnas tema' : 'Slå på säsongsteman för att visa temat för simmarna.'}</small>
  </div>
}
