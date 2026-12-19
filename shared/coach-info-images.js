export const maxInfoImages = 24
// Three JPEGs of 900 kB fit in a single request even after base64 encoding.
export const infoImageBatchSize = 3
export const maxInfoImageBytes = 900000
export const infoImageLabel = count => count === 1 ? '📷 Bild' : `📷 ${count} bilder`
