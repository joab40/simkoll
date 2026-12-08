const sectionPrefix = /^(insim|uppvärmning|huvudserie|serie|ben|arm|spec|teknik|fart|avsim|nedvarvning|styrka)\b/i
const startPart = /^(?:starttid|start|st\.?)\s*[:.]?\s*\d/i
const startSuffix = /\s+((?:starttid|start|st\.?)\s*[:.]?\s*\d[\d:.,-]*)$/i
const repeatOpening = /^(\d+)\s*[x×]\s*([\[{])$/i
const repeatClosing = /^([\]}])(?=$|\s|·)(?:\s*·\s*|\s*)(.*)$/
const closingBracket = { '[': ']', '{': '}' }

function workoutLine(line) {
  const clean = line.trim().replace(/^#+\s*/, '').replace(/^[-•]\s*/, '')
  if (sectionPrefix.test(clean) || (/^[^·]{1,42}:$/.test(clean) && !/\d/.test(clean))) {
    return { type: 'heading', text: clean.replace(/:$/, '') }
  }
  const parts = clean.split(/\s*·\s*/).filter(Boolean)
  const timeIndex = parts.findIndex(part => startPart.test(part))
  const time = timeIndex >= 0 ? parts.splice(timeIndex, 1)[0] : ''
  const text = parts.join(' · ')
  const suffix = time ? null : text.match(startSuffix)
  return {
    type: 'set',
    text: suffix ? text.slice(0, suffix.index) : text,
    start: time || suffix?.[1] || '',
    indented: /^\s/.test(line),
  }
}

export function parseWorkoutContent(content) {
  const rows = [], pending = []
  for (const line of String(content || '').split(/\r?\n/)) {
    if (!line.trim()) continue
    const row = workoutLine(line)
    if (row.type === 'set') {
      const opening = row.text.match(repeatOpening)
      if (opening) {
        pending.push({ row, count: opening[1], end: closingBracket[opening[2]], rows: [] })
        continue
      }

      const block = pending.at(-1)
      const closing = row.text.match(repeatClosing)
      if (block && closing?.[1] === block.end) {
        pending.pop()
        const destination = pending.at(-1)?.rows ?? rows
        if (block.rows.length) {
          destination.push({
            type: 'repeat', count: block.count, rows: block.rows,
            start: block.row.start || row.start,
            closingText: closing[2],
            closingStart: block.row.start ? row.start : '',
          })
        } else {
          destination.push(block.row, row)
        }
        continue
      }
    }
    const destination = pending.at(-1)?.rows ?? rows
    destination.push(row)
  }

  // Keep the original reading order if a draft ends before its closing bracket.
  while (pending.length) {
    const block = pending.pop()
    const destination = pending.at(-1)?.rows ?? rows
    destination.push(block.row, ...block.rows)
  }
  return rows
}
