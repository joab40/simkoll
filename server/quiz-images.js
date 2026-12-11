import { randomUUID } from 'node:crypto'
import { aiAvailability, supabaseRequest, supabaseStorageRequest, supabaseStorageUrl } from './supabase.js'
import { writeAiUsage } from './audit.js'
import { decodeExerciseImage as decodeImage } from './strength-images.js'
import { isQuizId, QUIZ_LIMITS } from '../shared/quiz.js'

const bucket = 'club-quiz-images'
const fail = (status, message) => Object.assign(new Error(message), { status })
const assetPath = /^[0-9a-f-]{36}\.(jpg|png|webp)$/
const imageIds = questions => [...new Set(questions.map(question => question.image?.id).filter(isQuizId))]

async function loadImages(ids) {
  const result = await supabaseRequest(`club_quiz_images?id=in.(${ids.join(',')})&select=id,coach_id,storage_path`)
  if (!result.ok) throw fail(503, 'Quizbilderna kunde inte hämtas. Kontrollera databasmigration 160.')
  return result.json()
}

async function signImages(assets) {
  const paths = assets.map(asset => asset.storage_path).filter(path => assetPath.test(path))
  if (!paths.length) return new Map()
  const result = await supabaseStorageRequest(`object/sign/${bucket}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ paths, expiresIn: 3600 }),
  })
  if (!result.ok) return new Map()
  return new Map((await result.json()).flatMap(entry => {
    const url = entry.signedURL || entry.signedUrl
    const relative = typeof url === 'string' && url.replace(/^\/storage\/v1/, '')
    return relative && relative.startsWith(`/object/sign/${bucket}/`)
      ? [[entry.path, supabaseStorageUrl(url)]] : []
  }))
}

export async function quizQuestionsWithImages(questions) {
  const ids = imageIds(questions)
  if (!ids.length) return questions
  const assets = await loadImages(ids).catch(() => [])
  const urls = await signImages(assets).catch(() => new Map())
  const urlsById = new Map(assets.map(asset => [asset.id, urls.get(asset.storage_path)]))
  return questions.map(question => question.image
    ? { ...question, image: { ...question.image, url: urlsById.get(question.image.id) || null } }
    : question)
}

export async function validateQuizImages(questions, coachId, existing) {
  const ids = imageIds(questions)
  if (!ids.length) return
  const allowed = new Set(imageIds(existing))
  const assets = await loadImages(ids)
  if (assets.length !== ids.length || assets.some(asset => asset.coach_id !== coachId && !allowed.has(asset.id))) {
    throw fail(400, 'En av bilderna är inte tillgänglig för det här quizet.')
  }
}

async function generateQuizImage(request, instructions) {
  const available = await aiAvailability()
  if (!available.allowed) throw fail(403, available.reason === 'limit' ? 'Klubbens AI-tak är nått.' : 'AI-stöd är avstängt i inställningarna.')
  if (!process.env.OPENAI_API_KEY) throw fail(503, 'AI-bilder är inte konfigurerade.')
  const storage = await supabaseStorageRequest(`bucket/${bucket}`)
  if (!storage.ok || (await storage.json()).public !== false) throw fail(503, 'Bildlagringen behöver databasmigration 160.')

  const model = process.env.OPENAI_QUIZ_IMAGE_MODEL || process.env.OPENAI_STRENGTH_IMAGE_MODEL || 'gpt-image-2.5-flare'
  const usage = { feature: 'quiz_question_image', model, role: 'coach' }
  let response
  try {
    response = await fetch('https://api.openai.com/v1/images/generations', {
      method: 'POST', signal: AbortSignal.timeout(160000),
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
      body: JSON.stringify({ model, n: 1, size: '1536x1024', quality: 'medium', output_format: 'webp', output_compression: 85,
        prompt: `Create one clear, polished illustration for a Swedish swimming club quiz. Composition and subject requested by the coach: ${JSON.stringify(instructions)}. Follow the visual description and use a readable landscape composition suitable for a phone and a TV. Use generic subjects and avoid readable text or logos, except for labels explicitly requested for the quiz.`,
      }),
    })
  } catch (error) {
    await writeAiUsage(request, { ...usage, status: 'failure', error: error.name })
    throw fail(503, error.name === 'TimeoutError' ? 'Bildgenereringen tog för lång tid.' : 'Bilden kunde inte genereras.')
  }
  const data = await response.json().catch(() => ({}))
  const encoded = response.ok && data.data?.[0]?.b64_json
  await writeAiUsage(request, { ...usage, response: data, status: encoded ? 'success' : 'failure', error: encoded ? null : `HTTP ${response.status}` })
  if (!encoded) throw fail(503, response.status === 429 ? 'Bildtjänstens anropsgräns är nådd. Försök senare.' : 'Bilden kunde inte genereras.')
  try { return decodeImage(`data:image/webp;base64,${encoded}`) }
  catch { throw fail(502, 'Bildtjänsten skickade en bild som inte gick att läsa.') }
}

export async function createQuizImage(request, coachId) {
  const { action, dataUrl } = request.body
  let decoded
  if (action === 'generate-quiz-image') {
    const instructions = typeof request.body.instructions === 'string' ? request.body.instructions.trim() : ''
    if (!instructions || instructions.length > QUIZ_LIMITS.imageInstructions) throw fail(400, 'Beskriv bilden med högst 1 000 tecken.')
    decoded = await generateQuizImage(request, instructions)
  } else {
    try { decoded = decodeImage(dataUrl) } catch (error) { throw fail(400, error.message) }
  }

  const id = randomUUID()
  const path = `${id}.${decoded.extension}`
  const stored = await supabaseStorageRequest(`object/${bucket}/${path}`, {
    method: 'POST', headers: { 'Content-Type': decoded.mime, 'x-upsert': 'false' }, body: decoded.bytes,
  })
  if (!stored.ok) throw fail(503, 'Bilden kunde inte sparas. Kontrollera databasmigration 160.')
  const asset = { id, coach_id: coachId, storage_path: path }
  let saved
  // A lost response can mean the metadata was committed. Keep the uploaded
  // bytes until its outcome is known.
  try { saved = await supabaseRequest('club_quiz_images', { method: 'POST', body: JSON.stringify(asset) }) }
  catch { throw fail(503, 'Bildens lagring kunde inte bekräftas.') }
  if (!saved.ok) {
    await supabaseStorageRequest(`object/${bucket}`, {
      method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prefixes: [path] }),
    }).catch(() => {})
    throw fail(503, 'Bilden kunde inte kopplas till quizet.')
  }
  const urls = await signImages([asset]).catch(() => new Map())
  return { id, alt: '', url: urls.get(path) || null }
}
