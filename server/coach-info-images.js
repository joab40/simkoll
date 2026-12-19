import { createHash, randomUUID } from 'node:crypto'
import { maxInfoImages, infoImageBatchSize, maxInfoImageBytes } from '../shared/coach-info-images.js'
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
function validJpeg(bytes, maxSide = 2560) {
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
      if (!width || !height || Math.max(width,height)>maxSide) return false
      hasFrame = true
    }
    offset += 2+length
  }
  return false
}

export function decodeInfoImages(images = []) {
  if (!Array.isArray(images) || images.length > infoImageBatchSize) throw new Error('Ladda upp högst tre bilder åt gången.')
  return images.map(value => {
    const {mime,bytes} = decodeExerciseImage(value)
    if (mime !== 'image/jpeg' || !validJpeg(bytes)) {
      throw new Error('Bilden är för stor eller skadad. Välj en annan bild.')
    }
    return bytes
  })
}

// The first three tiles share one small JPEG. Older uploads have originals only.
export function decodeInfoPreview(value, count) {
  if (value === undefined) return null
  if (!count || typeof value !== 'string' || value.length > 200000) throw new Error('Ogiltig förhandsbild.')
  const {mime,bytes} = decodeExerciseImage(value)
  if (mime !== 'image/jpeg' || !validJpeg(bytes, 768)) throw new Error('Ogiltig förhandsbild.')
  return bytes
}

export async function removeInfoImages(rows) {
  const paths = rows.flatMap(row => {
    const originals = pathsFor(row)
    return originals.length ? [...originals, row.id + '/preview.jpg'] : []
  })
  for (let i=0; i<paths.length; i+=100) {
    const result = await supabaseStorageRequest(`object/${bucket}`, {
      method:'DELETE', headers:json, body:JSON.stringify({prefixes:paths.slice(i,i+100)}),
    }).catch(()=>null)
    if (!result?.ok) { console.warn('coach_info_images/cleanup_failed'); return false }
  }
  return true
}

async function checkPrivateBucket() {
  const storage = await supabaseStorageRequest(`bucket/${bucket}`)
  if (!storage.ok || (await storage.json()).public !== false) throw invalidStorage('Bildlagringen är inte klar. Kontakta klubbens administratör.')
}

async function uploadBatch(id, offset, images, preview) {
  const files = images.map((body,i) => [offset+i, body])
  if (preview) files.push(['preview', preview])
  const uploads = await Promise.allSettled(files.map(([name,body]) =>
    supabaseStorageRequest(`object/${bucket}/${id}/${name}.jpg`, {
      method:'POST', headers:{'Content-Type':'image/jpeg','x-upsert':'false'}, body,
    })))
  return uploads.slice(0,images.length).every(upload => upload.value?.ok)
}

export async function insertInfoMessage(row, images, preview) {
  if (images.length) {
    await checkPrivateBucket()
    row = {...row,id:randomUUID(),image_count:images.length}
    if (!await uploadBatch(row.id, 0, images, preview)) {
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

// Check the original message before every read. Never accept paths from the client.
export async function readInfoImage(id, index, role, viewer, { isPrivate = false, ifNoneMatch } = {}) {
  const preview = index === 'preview'
  if (!preview && (typeof index!=='string' || !/^(0|[1-9]\d?)$/.test(index) || Number(index) >= maxInfoImages)) return null
  if (typeof id!=='string' || !idPattern.test(id) || (role!=='coach' && (role!=='swimmer' || !viewer?.id))) return null
  const recipientFilter = role === 'coach' ? '' : `&recipient_profile_id=eq.${viewer.id}`
  const result = await supabaseRequest(isPrivate
    ? `private_messages?id=eq.${id}&sender_role=eq.coach&recipient_role=eq.swimmer${recipientFilter}&select=id,image_count,sender_role,recipient_role,recipient_profile_id&limit=1`
    : `open_chat_messages?id=eq.${id}&deleted_at=is.null&select=id,image_count,sender_role,visibility,target_groups,deleted_at&limit=1`)
  if (!result.ok) throw new Error('Image lookup failed')
  const [row] = await result.json()
  if (row?.id !== id || row.sender_role !== 'coach') return null
  if (isPrivate) {
    if (row.recipient_role !== 'swimmer' || !row.recipient_profile_id || (role !== 'coach' && row.recipient_profile_id !== viewer.id)) return null
  } else if (row.visibility !== 'group' || !visibleInfo(row,role,viewer)) return null
  const paths = pathsFor(row)
  const path = preview && paths.length ? id + '/preview.jpg' : paths[Number(index)]
  if (!path) return null

  // Published album paths are immutable (random message ID, no upserts).
  // Validate the audience above even when the browser already has the JPEG.
  const etag = role === 'swimmer' && !isPrivate
    ? '"' + createHash('sha256').update(viewer.id + '/' + path).digest('base64url') + '"'
    : null
  if (etag && ifNoneMatch === etag) return { etag, notModified:true }
  const image = await supabaseStorageRequest(`object/${bucket}/${path}`)
  if (image.status===404 || (preview && image.status===400)) return null
  if (!image.ok) throw new Error('Image fetch failed')
  return { etag, bytes:Buffer.from(await image.arrayBuffer()) }
}

const albumError = (status, message) => Object.assign(new Error(message), { status })
const staleAlbum = () => albumError(409, 'Bilduppladdningen är ofullständig eller har gått ut. Kontrollera chatten innan du försöker igen.')
export function validAlbum(uploadId, imageCount, isPrivate = false) {
  return typeof uploadId === 'string' && idPattern.test(uploadId) && Number.isInteger(imageCount)
    && imageCount > (isPrivate ? 0 : infoImageBatchSize) && imageCount <= maxInfoImages
}

export async function stageInfoImages({ uploadId, imageCount, offset, images, preview }, owner, isPrivate = false) {
  const id = offset === 0 && uploadId === undefined ? randomUUID() : uploadId
  if (!validAlbum(id, imageCount, isPrivate) || !Number.isInteger(offset) || offset < 0 || offset >= imageCount
      || offset % infoImageBatchSize !== 0 || !Array.isArray(images)
      || images.length !== Math.min(infoImageBatchSize, imageCount-offset)) {
    throw albumError(400, 'Ogiltigt antal bilder eller fel ordning på uppladdningen.')
  }
  let batch, cover
  try {
    batch = decodeInfoImages(images)
    cover = decodeInfoPreview(preview, offset === 0 && batch.length)
  }
  catch (error) { throw albumError(400, error.message) }
  const filter = 'coach_info_uploads?id=eq.' + id + '&owner_key=eq.' + encodeURIComponent(owner)
    + '&uploaded=eq.' + offset + '&image_count=eq.' + imageCount + '&expires_at=gt.' + encodeURIComponent(new Date().toISOString())
  if (offset === 0) {
    if (!isPrivate) {
      const settings = await supabaseRequest('app_settings?setting_key=eq.webapp&select=setting_value&limit=1')
      if (!settings.ok || (await settings.json())[0]?.setting_value?.openChat?.enabled !== true) {
        throw albumError(403, 'Tränarinfo är avstängt.')
      }
    }
    await checkPrivateBucket()
    const created = await supabaseRequest('coach_info_uploads', {
      method:'POST', body:JSON.stringify({id, owner_key:owner, image_count:imageCount}),
    })
    if (!created.ok) throw invalidStorage(`Kunde inte starta bilduppladdningen. Kontrollera att SQL ${isPrivate ? 176 : 175} är körd.`)
  } else {
    const [current] = await Promise.all([supabaseRequest(filter + '&select=id'), checkPrivateBucket()])
    if (!current.ok || !(await current.json()).length) throw staleAlbum()
  }
  if (!await uploadBatch(id, offset, batch, cover)) throw invalidStorage('Uppladdningen avbröts. Bilderna finns kvar i utkastet.')
  const uploaded = offset + batch.length
  const result = await supabaseRequest(filter, {
    method:'PATCH', headers:{Prefer:'return=representation'}, body:JSON.stringify({uploaded}),
  })
  if (!result.ok || !(await result.json()).length) throw staleAlbum()
  return {uploadId:id, uploaded}
}

export async function publishInfoAlbum({uploadId, imageCount, important, requiresConfirmation}, owner, content, targetGroups) {
  const result = await supabaseRequest('rpc/publish_coach_info_album', {
    method:'POST', body:JSON.stringify({
      p_id:uploadId, p_owner:owner, p_count:imageCount, p_content:content, p_groups:targetGroups ?? null,
      ...(important === true && requiresConfirmation === true ? {p_requires_confirmation:true} : {}),
      ...(important === true ? {p_important:true} : {}),
    }),
  })
  if (!result.ok) throw invalidStorage('Meddelandet kunde inte sparas. Försök igen.')
  const [message] = await result.json()
  if (!message) throw staleAlbum()
  return message
}

export async function publishPrivateAlbum({uploadId, imageCount, owner}, row, read = supabaseRequest) {
  const result = await read('rpc/publish_private_message_album', {
    method:'POST', body:JSON.stringify({
      p_id:uploadId, p_owner:owner, p_count:imageCount, p_content:row.content,
      p_recipient:row.recipient_profile_id, p_question:row.reply_to_open_chat_id ?? null,
      ...(row.requires_confirmation ? {p_requires_confirmation:true} : {}),
      ...(row.important ? {p_important:true} : {}),
    }),
  })
  if (!result.ok) throw invalidStorage(`Det privata meddelandet kunde inte sparas. Kontrollera att SQL ${row.requires_confirmation ? 178 : row.important ? 177 : 176} är körd.`)
  const [message] = await result.json()
  if (!message) throw staleAlbum()
  return message
}

// Published rows are atomically removed from the queue. Allow outstanding uploads
// to finish before cleanup and keep the queue entry on a Storage failure.
export async function cleanExpiredInfoUploads() {
  const cutoff = encodeURIComponent(new Date(Date.now() - 10*60*1000).toISOString())
  const expired = await supabaseRequest('coach_info_uploads?expires_at=lt.' + cutoff + '&select=id,image_count&order=expires_at&limit=40')
  if (!expired.ok) throw new Error('Album cleanup unavailable')
  const rows = await expired.json()
  if (!rows.length || !await removeInfoImages(rows)) return
  const removed = await supabaseRequest('coach_info_uploads?id=in.(' + rows.map(row=>row.id).join(',') + ')', {method:'DELETE'})
  if (!removed.ok) throw new Error('Album cleanup incomplete')
}
