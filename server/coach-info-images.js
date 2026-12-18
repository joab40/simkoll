import { randomUUID } from 'node:crypto'
import { maxInfoImages, maxInfoImageBytes } from '../shared/coach-info-images.js'
import { visibleInfo } from './coach-info-audience.js'
import { supabaseRequest, supabaseStorageRequest } from './supabase.js'
import { decodeExerciseImage } from './strength-images.js'

const bucket = 'coach-info-images'
const idPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const json = { 'Content-Type': 'application/json' }
const invalidStorage = message => Object.assign(new Error(message), { status: 503 })
const pathsFor = ({id,image_count}) => idPattern.test(id) && Number.isInteger(image_count) && image_count>0 && image_count<=maxInfoImages
  ? Array.from({length:image_count}, (_,i)=>`${id}/${i}.jpg`) : []

// Inspect JPEG segment lengths and dimensions before accepting a browser export.
function validJpeg(bytes) {
  if (bytes.length < 100 || bytes.length > maxInfoImageBytes || bytes.at(-2)!==255 || bytes.at(-1)!==217) return false
  let hasFrame = false
  for (let offset=2; offset+4<bytes.length;) {
    if (bytes[offset]!==255) return false
    const marker = bytes[offset+1]
    const length = bytes.readUInt16BE(offset+2)
    if (length<2 || offset+2+length>=bytes.length-2) return false
    if (marker===0xda) return hasFrame
    if (marker===0xc0 || marker===0xc2) {
      if (length<8 || hasFrame) return false
      const height = bytes.readUInt16BE(offset+5), width = bytes.readUInt16BE(offset+7)
      if (!width || !height || Math.max(width,height)>2560) return false
      hasFrame = true
    }
    offset += 2+length
  }
  return false
}

export function decodeInfoImages(images = []) {
  if (!Array.isArray(images) || images.length > maxInfoImages) throw new Error('Bifoga högst tre bilder.')
  return images.map(value => {
    const {mime,bytes} = decodeExerciseImage(value)
    if (mime !== 'image/jpeg' || !validJpeg(bytes)) {
      throw new Error('Bilden är för stor eller skadad. Välj en annan bild.')
    }
    return bytes
  })
}

export async function removeInfoImages(rows) {
  const paths = rows.flatMap(pathsFor)
  for (let i=0; i<paths.length; i+=100) {
    const result = await supabaseStorageRequest(`object/${bucket}`, {
      method:'DELETE', headers:json, body:JSON.stringify({prefixes:paths.slice(i,i+100)}),
    }).catch(()=>null)
    if (!result?.ok) console.warn('coach_info_images/cleanup_failed')
  }
}

export async function insertInfoMessage(row, images) {
  if (images.length) {
    const storage = await supabaseStorageRequest(`bucket/${bucket}`)
    if (!storage.ok || (await storage.json()).public !== false) throw invalidStorage('Bildlagringen är inte klar. Kontakta klubbens administratör.')
    row = {...row,id:randomUUID(),image_count:images.length}
    const uploads = await Promise.allSettled(pathsFor(row).map((path,i) =>
      supabaseStorageRequest(`object/${bucket}/${path}`, {
        method:'POST', headers:{'Content-Type':'image/jpeg','x-upsert':'false'}, body:images[i],
      })))
    if (uploads.some(upload=>!upload.value?.ok)) {
      await removeInfoImages([row])
      throw invalidStorage('Bilderna kunde inte laddas upp. Försök igen.')
    }
  }
  // An interrupted response may follow a committed insert. Clean up only on rejection.
  const result = await supabaseRequest('open_chat_messages', { method:'POST', headers:{ Prefer:'return=representation' }, body:JSON.stringify(row) })
  if (!result.ok) {
    await removeInfoImages([row])
    throw invalidStorage('Meddelandet kunde inte sparas. Försök igen.')
  }
  const [message] = await result.json()
  return message
}

// Only serve images for a still-visible announcement. Never accept paths from the client.
export async function readInfoImage(id, index, role, viewer) {
  if (typeof index!=='string' || !/^[0-2]$/.test(index) || typeof id!=='string' || !idPattern.test(id) || (role!=='coach' && (role!=='swimmer' || !viewer?.id))) return null
  const result = await supabaseRequest(`open_chat_messages?id=eq.${id}&deleted_at=is.null&select=id,image_count,sender_role,visibility,target_groups,deleted_at&limit=1`)
  if (!result.ok) throw new Error('Image lookup failed')
  const [row] = await result.json()
  if (row?.id!==id || row.sender_role!=='coach' || row.visibility!=='group' || !visibleInfo(row,role,viewer)) return null
  const path = pathsFor(row)[Number(index)]
  if (!path) return null
  const image = await supabaseStorageRequest(`object/${bucket}/${path}`)
  if (image.status===404) return null
  if (!image.ok) throw new Error('Image fetch failed')
  return Buffer.from(await image.arrayBuffer())
}
