import { lazy, Suspense } from 'react'
import './new-year-theme.css'

// Decorative assets are only requested when this theme is displayed.
// A failed download should never interrupt a swimmer's check-in.
const Scene = lazy(() => import('./new-year-scene.jsx').catch(() => ({ default: () => null })))

export default function NewYearBanner({ animate }) {
  return <div className="new-year-banner">
    <Suspense fallback={null}><Scene animate={animate} /></Suspense>
  </div>
}
