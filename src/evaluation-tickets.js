import {ticketAlphabet} from '../shared/evaluation.js'

// 12 independent symbols from a 32-character alphabet, printed only once.
// Only hashes leave the manager's browser when the round opens.
export async function makeTickets(sizes) {
  const sheets=[],tickets={}
  for (const [role,count] of Object.entries(sizes)) {
    const codes=Array.from({length:count},()=>Array.from(crypto.getRandomValues(new Uint8Array(12)),n=>ticketAlphabet[n&31]).join(''))
    sheets.push({role,codes})
    tickets[role]=await Promise.all(codes.map(async code=>{
      const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(code))
      return Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('')
    }))
  }
  return {sheets,tickets}
}
