export const swimmerThemes = {
  none: 'Standard',
  halloween: 'Halloween 🎃',
  snow: 'Snö ❄️',
  christmas: 'Jul 🎄',
  'new-year': 'Nyår 🎆',
}

export function swimmerThemeFor(settings) {
  const name = settings.swimmerTheme || settings.swimmer?.theme
  return typeof name === 'string' && Object.hasOwn(swimmerThemes, name) ? name : 'none'
}
