export const swimmerThemes = {
  none: 'Standard',
  halloween: 'Halloween 🎃',
  snow: 'Snö ❄️',
  christmas: 'Jul 🎄',
  'new-year': 'Nyår 🎆',
  january: 'Januari 🦭',
}

export function swimmerThemeFor(settings) {
  const name = settings.swimmerTheme || settings.swimmer?.theme
  return typeof name === 'string' && Object.hasOwn(swimmerThemes, name) ? name : 'none'
}
