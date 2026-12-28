import { reportGrants } from './reports.js'
import { moduleAllowsGroup } from './club-modules.js'

const personalViews = new Set(['flight-record', 'quiz', 'reports', 'followup', 'jump', 'meets', 'legends', 'qualifications'])
export const requiresCoachAccount = key => personalViews.has(key)

// Menu visibility is checked separately. For the attendance shortcut a regular
// coach also needs the report type and a group covered by the reports module.
export function hasAttendanceReport(role, assignment, setting) {
  if (role !== 'coach') return true
  const grants = reportGrants(assignment?.reports)
  return grants.types.includes('attendance') && grants.groups.some(id => moduleAllowsGroup(setting, id))
}

export const COACH_NAV_ITEMS = [
  { key: 'today', label: 'Idag', mobile: 'Idag' }, { key: 'control-panel', label: 'Veckan', mobile: 'Veckan' }, { key: 'swimmers', label: 'Simmare', mobile: 'Simmare' },
  { key: 'flight-record', label: 'Flight Record', mobile: 'Flight Record' },
  { key: 'groups', label: 'Grupper', mobile: 'Grupper' }, { key: 'workout', label: 'Pass', mobile: 'Pass' },
  { key: 'planning', label: 'Planering', mobile: 'Plan' }, { key: 'competition-calendar', label: 'Tävlingskalender', mobile: 'Tävling' },
  { key: 'community', label: 'Meddelanden', mobile: 'Meddelanden' }, { key: 'meeting', label: 'Veckomöte', mobile: 'Möte' },
  { key: 'trends', label: 'Grupptrend', mobile: 'Trend' }, { key: 'history', label: 'Historik', mobile: 'Historik' },
  { key: 'coach-feed', label: 'Tränarflöde', mobile: 'Flöde' },
  { key: 'talks', label: 'Utvecklingssamtal', mobile: 'Samtal' }, { key: 'competition', label: 'Tävlingsresultat', mobile: 'Resultat' },
  { key: 'workout-library', label: 'Passbibliotek', mobile: 'Bibliotek' }, { key: 'goals', label: 'Utvecklingsmål', mobile: 'Mål' },
  { key: 'programs', label: 'Träningsprogram', mobile: 'Program' }, { key: 'strength-programs', label: 'Styrkeprogram', mobile: 'Styrka' },
  { key: 'dryland-programs', label: 'Landprogram', mobile: 'Land' },
  { key: 'legends', label: 'Swim Legends', mobile: 'Legends' },
  { key: 'games', label: 'Veckans spel', mobile: 'Spel' },
  { key: 'qualifications', label: 'Kvalkollen', mobile: 'Kval' },
  { key: 'meets', label: 'Simtävlingar', mobile: 'Starter' },
  { key: 'jump', label: 'Simkoll Jump', mobile: 'Jump' },
  { key: 'followup', label: 'Uppföljning', mobile: 'Uppföljning' },
  { key: 'reports', label: 'Rapporter', mobile: 'Rapporter' },
  { key: 'quiz', label: 'Quiz', mobile: 'Quiz' },
  { key: 'rewards', label: 'Poäng & nivåer', mobile: 'Poäng' }, { key: 'app-feedback', label: 'Appfeedback', mobile: 'Feedback' },
  { key: 'faq', label: 'FAQ', mobile: 'FAQ' }, { key: 'legal', label: 'Info & villkor', mobile: 'Info' },
]

export const COACH_MENU_FEATURES = COACH_NAV_ITEMS.filter(({ key }) => key !== 'today').map(({ key, label }) => [key, label])
// Messages have a permanent header shortcut when enabled, not a duplicate tab.
export const COACH_OVERVIEW_FEATURES = COACH_MENU_FEATURES.filter(([key]) => key !== 'community')

export const COACH_MENU_SECTIONS = [
  ['Arbeta', ['workout', 'swimmers', 'groups', 'community']],
  ['Följa upp', ['control-panel', 'followup', 'reports', 'jump', 'flight-record', 'meeting', 'trends', 'history', 'coach-feed', 'competition', 'rewards']],
  ['Planera & stötta', ['planning', 'competition-calendar', 'meets', 'qualifications', 'talks', 'goals', 'programs', 'strength-programs', 'dryland-programs', 'workout-library', 'quiz', 'games', 'legends']],
  ['Övrigt', ['push-settings', 'app-feedback', 'faq', 'legal', 'storage']],
]

export function coachVisibility(settings, key) {
  const menu = settings.coach?.[key] !== false
  return { menu, shortcut: menu && key !== 'community' && settings.overview?.[key] !== false }
}

export function changeCoachVisibility(settings, key, column, checked) {
  const current = coachVisibility(settings, key)
  const menu = column === 'menu' ? checked : checked || current.menu
  const shortcut = column === 'shortcut' ? checked : menu && current.shortcut
  return {
    ...settings,
    coach: { ...settings.coach, [key]: menu },
    overview: { ...settings.overview, [key]: shortcut && key !== 'community' },
  }
}

export function coachShortcutOrder(order) {
  const keys = COACH_NAV_ITEMS.map(item => item.key).filter(key => key !== 'community')
  const saved = Array.isArray(order) ? order.filter(key => keys.includes(key)) : []
  return [...new Set([...saved, ...keys])]
}

export function moveCoachShortcut(settings, from, to) {
  const order = coachShortcutOrder(settings.overviewOrder)
  const target = order.indexOf(to)
  if (target < 0 || !order.includes(from) || from === to) return settings
  order.splice(order.indexOf(from), 1)
  order.splice(target, 0, from)
  return { ...settings, overviewOrder: order }
}

// Assignments are explicit grants. Unlike legacy global settings, absent
// keys (including future features) must stay off for an ordinary coach.
export function assignedNavigation(assignment) {
  const coach = {}, overview = {}
  for (const [key] of COACH_MENU_FEATURES) {
    coach[key] = assignment?.coach?.[key] === true
    overview[key] = coach[key] && key !== 'community' && assignment?.overview?.[key] === true
  }
  return { coach, overview, overviewOrder: coachShortcutOrder(assignment?.overviewOrder), reports: reportGrants(assignment?.reports) }
}

export function accountNavigation(account, defaults = {}) {
  if (!account) return defaults
  const restricted = account.role === 'coach'
  const base = restricted ? assignedNavigation(account.navigation_assignment) : defaults
  const personal = account.personal_settings_enabled ? account.personal_settings : null
  const coach = {}, overview = {}
  for (const [key] of COACH_MENU_FEATURES) {
    const allowed = coachVisibility(base, key)
    coach[key] = (!restricted || allowed.menu) && (personal?.coach?.[key] ?? allowed.menu)
    overview[key] = coach[key] && key !== 'community' && (!restricted || allowed.shortcut)
      && (personal?.overview?.[key] ?? allowed.shortcut)
  }
  return { ...defaults, coach, overview, overviewOrder: coachShortcutOrder(personal?.overviewOrder ?? base.overviewOrder) }
}

// Store only choices to hide an assigned item. New grants then start checked.
export function personalNavigation(assignment, requested) {
  const allowed = assignedNavigation(assignment)
  const coach = {}, overview = {}
  for (const [key] of COACH_MENU_FEATURES) {
    if (allowed.coach[key] && requested.coach?.[key] === false) coach[key] = false
    if (allowed.overview[key] && requested.overview?.[key] === false) overview[key] = false
  }
  const order = coachShortcutOrder(requested.overviewOrder)
  const visible = key => key === 'today' || allowed.overview[key]
  return order.filter(visible).join() === allowed.overviewOrder.filter(visible).join()
    ? { coach, overview }
    : { coach, overview, overviewOrder: order.filter(visible) }
}
