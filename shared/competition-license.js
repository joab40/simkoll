// Local input guard, not a check against the federation's licence register.
export function normalizeLicense(value) {
  if (typeof value !== 'string') return ''
  const code = value.trim()
  if (!/^[a-zA-Z0-9]{3,16}$/.test(code) || !/[0-9]/.test(code) || code.replace(/[^0-9]/g, '').length >= 10) return ''
  return code.toUpperCase()
}

export const licenseHint = 'Ange 3–16 bokstäver (A–Z) och siffror, varav 1–9 siffror. Skriv aldrig personnummer.'
