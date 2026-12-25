import { deferredPanel } from './deferred-panel.jsx'

export const WorkoutPresentation = deferredPanel(() => import('./workout-presentation.jsx'), 'Öppnar presentationsläget…')
export const WorkoutEditor = deferredPanel(() => import('./workout-editor.jsx'), 'Öppnar passredigeraren…')
