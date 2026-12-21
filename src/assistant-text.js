// Deliberately small text format. User and model content never becomes HTML.
export function answerBlocks(text) {
  const blocks = []
  let current
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim()
    if (!line) { current = null; continue }
    const match = /^(?:(#{1,6})|([-*•–])|(\d{1,3})[.)])\s+(.+)$/.exec(line)
    const type = !match ? 'p' : match[1] ? 'heading' : match[2] ? 'ul' : 'ol'
    if (type !== current?.type || type === 'heading') {
      current = { type, lines: [] }
      if (type === 'ol') current.start = Number(match[3])
      blocks.push(current)
    }
    current.lines.push(match ? match[4] : line)
  }
  return blocks
}

export function emphasizedParts(line) {
  return line.split(/\*\*([^*\n]+)\*\*/g)
}
