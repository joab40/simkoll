export const LEGENDS_INTRO = 'Skapa din egen simmare, träna starter och vändningar och samla utrustning. Kanske kan du en dag utmana dina lagkompisar!'
export const LEGENDS_CHOICES = { yes: 'Ja, gärna!', maybe: 'Kanske', no: 'Nej, tack' }
export const LEGENDS_SUGGESTION_LIMIT = 300
export const LEGENDS_IMAGE_LIMIT = 450000

export const LEGENDS_COIN_GRANT_LIMIT = 10000
export const validCoinGrant = value => Number.isInteger(value) && value >= 1 && value <= LEGENDS_COIN_GRANT_LIMIT
