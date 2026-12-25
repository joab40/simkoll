// Simulated signal-to-feet-off times in hundredths. A 230 ms tap is neutral.
// The fastest credited tap (120 ms) and full start skill give 0.55 s.
export const neutralStart = skill => Math.round(76 - 10 * skill)
export const startTapEffect = ms => ms === null ? 55 : Math.round(Math.max(ms, 120) / 10) - 23
