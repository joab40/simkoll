import React, { useEffect, useMemo, useRef, useState } from 'react'
import { maxInfoImages, maxInfoImageBytes, infoImageBatchSize } from '../shared/coach-info-images.js'
import { infoImageCache } from './info-image-cache.js'
import { createAlbumLoader } from './info-album-loader.js'
import ChatReadDialog from './chat-read-dialog.jsx'
import './coach-info-images.css'

// Re-encode locally before upload. This also removes the original name and GPS metadata.
export async function prepareImage(file) {
  if (!/^image\/(jpeg|png|webp|heic|heif|avif|gif)$/i.test(file.type)) throw new Error('Välj en bild, till exempel JPG eller PNG.')
  const src = URL.createObjectURL(file)
  const canvas = document.createElement('canvas')
  try {
    const image = new Image()
    image.src = src
    await image.decode().catch(() => { throw new Error('Bilden kunde inte läsas. Prova JPG eller PNG.') })
    const ctx = canvas.getContext('2d')
    for (const [size, quality] of [[2560,.92],[2048,.83],[1600,.76],[1200,.68]]) {
      const ratio = Math.min(1, size/Math.max(image.naturalWidth, image.naturalHeight))
      canvas.width = Math.max(1, Math.round(image.naturalWidth*ratio))
      canvas.height = Math.max(1, Math.round(image.naturalHeight*ratio))
      ctx.fillStyle = 'white'
      ctx.fillRect(0,0,canvas.width,canvas.height)
      ctx.drawImage(image,0,0,canvas.width,canvas.height)
      const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', quality))
      if (blob?.type === 'image/jpeg' && blob.size <= maxInfoImageBytes) {
        // Keep only small draft previews decoded while composing a large album.
        const scale = Math.min(1, 360 / Math.max(canvas.width, canvas.height))
        canvas.width = Math.max(1, Math.round(canvas.width * scale))
        canvas.height = Math.max(1, Math.round(canvas.height * scale))
        ctx.fillStyle = 'white'
        ctx.fillRect(0,0,canvas.width,canvas.height)
        ctx.drawImage(image,0,0,canvas.width,canvas.height)
        return { blob, preview:canvas.toDataURL('image/jpeg', .75) }
      }
    }
    throw new Error('Bilden är för stor. Försök med en mindre bild.')
  } finally {
    URL.revokeObjectURL(src)
    canvas.width = canvas.height = 0
  }
}

export function useInfoImages({ onStart, sending, setStatus }) {
  const [images, setImages] = useState([])
  const [preparing, setPreparing] = useState(false)
  const busy = useRef(false)
  async function add(files) {
    if (!files.length || busy.current || sending) return
    if (files.length+images.length>maxInfoImages) return setStatus(`Du kan bifoga upp till ${maxInfoImages} bilder per meddelande.`)
    onStart()
    busy.current = true
    setPreparing(true)
    setStatus('Förbereder bilder…')
    try {
      const prepared = []
      for (const file of files) {
        setStatus(`Förbereder bild ${prepared.length + 1} av ${files.length}…`)
        prepared.push(await prepareImage(file))
      }
      setImages([...images,...prepared])
      setStatus('')
    } catch (error) { setStatus(error.message) }
    finally { setPreparing(false); busy.current = false }
  }
  function paste(event) {
    const files = Array.from(event.clipboardData.files).filter(file => file.type.startsWith('image/'))
    if (!files.length) return
    event.preventDefault()
    void add(files)
  }
  return { images, preparing, add, paste, clear:()=>setImages([]),
    remove:index=>{ setImages(images.filter((_,i)=>i!==index)); setStatus('') } }
}

export function ImportantButton({important, setImportant, sending}) {
  return <button type="button" className="info-important" aria-pressed={important} aria-label="Viktig notis"
        title="Viktig notis" disabled={sending} onClick={() => setImportant(value => !value)}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M5 10a7 7 0 0 1 14 0c0 4 2 5 2 7H3c0-2 2-3 2-7M10 20a2.4 2.4 0 0 0 4 0M12 7v4M12 14h.01"/>
        </svg>
        <span>Viktig notis</span>
      </button>
}

export function useImportantNotice() {
  const [important, toggle] = useState(false)
  const [requiresConfirmation, setRequiresConfirmation] = useState(false)
  function setImportant(value) {
    setRequiresConfirmation(false)
    toggle(value)
  }
  const notice = important ? {important:true, ...(requiresConfirmation ? {requiresConfirmation:true} : {})} : {}
  return {important, setImportant, notice, requiresConfirmation, setRequiresConfirmation}
}

export function ImportantNote({requiresConfirmation, setRequiresConfirmation, sending}) {
  return <label className="info-important-note">
    <input type="checkbox" checked={requiresConfirmation} disabled={sending}
      onChange={event=>setRequiresConfirmation(event.target.checked)}/>
    <span><strong>Kräv bekräftelse</strong>
      <small>{requiresConfirmation ? 'Fästs tills simmaren väljer ”Jag har läst och förstått”.' : 'Meddelandet markeras som viktigt. Inget svar krävs.'}</small>
    </span>
  </label>
}

export function ImagePicker({ attachments, sending }) {
  const input = useRef(null)
  const disabled = sending || attachments.preparing || attachments.images.length>=maxInfoImages
  return <div className="info-image-picker">
    <input hidden ref={input} type="file" accept="image/*" multiple disabled={disabled} onChange={event=>{
      const files = Array.from(event.target.files)
      event.target.value = ''
      void attachments.add(files)
    }}/>
    <button type="button" disabled={disabled} aria-busy={attachments.preparing} aria-label="Bifoga bilder" title={`Välj upp till ${maxInfoImages} bilder eller klistra in i textfältet`} onClick={()=>input.current.click()}>
      <svg width="20" height="20" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
        <rect x="3" y="3" width="18" height="18" rx="4"/><circle cx="8.5" cy="8.5" r="1.6"/><path d="m3 17 5-4 3 2 5-5 5 5"/>
      </svg> Bild
    </button>
  </div>
}

export function DraftImages({ attachments, sending }) {
  if (!attachments.images.length || sending) return null
  return <div className="info-image-draft">
    <div>{attachments.images.map(({preview},i)=><button type="button" key={i} aria-label={`Ta bort bild ${i+1}`} disabled={attachments.preparing} onClick={()=>attachments.remove(i)}>
      <img src={preview} alt=""/><span aria-hidden="true">×</span>
    </button>)}</div>
    <small>{attachments.images.length} / {maxInfoImages}</small>
  </div>
}

export function encodeImage({blob}) {
  return new Promise((resolve,reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result)
    reader.onerror = () => reject(new Error('Bilden kunde inte läsas. Försök igen.'))
    reader.readAsDataURL(blob)
  })
}

// One strip, one authorized fetch per visible album. Originals stay separate.
async function albumPreview(images) {
  if (images.length === 1) return images[0].preview
  const tiles = images.slice(0,3)
  const canvas = document.createElement('canvas')
  const size = 240
  canvas.width = size * tiles.length
  canvas.height = size
  const ctx = canvas.getContext('2d')
  const photos = await Promise.all(tiles.map(async tile => {
    const image = new Image()
    image.src = tile.preview
    await image.decode()
    return image
  }))
  photos.forEach((photo,i) => {
    const side = Math.min(photo.width, photo.height)
    ctx.drawImage(photo, (photo.width-side)/2, (photo.height-side)/2, side, side, i*size, 0, size, size)
  })
  return canvas.toDataURL('image/jpeg', .75)
}

export async function uploadInfoImages(images, post, setStatus, thread) {
  const imageCount = images.length
  const cover = await albumPreview(images).catch(()=>null)
  const preview = cover && cover.length <= 200000 ? cover : undefined
  if (!thread && imageCount <= infoImageBatchSize) return { preview, images:await Promise.all(images.map(encodeImage)) }
  const target = thread
    ? { action:'upload-private-images', kind:thread.kind, threadId:thread.id }
    : { action:'upload-info-images' }
  let uploadId
  for (let offset=0; offset<imageCount; offset+=infoImageBatchSize) {
    const batch = images.slice(offset,offset+infoImageBatchSize)
    setStatus(`Laddar upp bilder · ${offset} av ${imageCount} klara…`)
    const result = await post({ ...target, uploadId, imageCount, offset, preview:offset===0 ? preview : undefined, images:await Promise.all(batch.map(encodeImage)) })
    if (!result.uploadId || (uploadId && uploadId !== result.uploadId) || result.uploaded !== offset+batch.length) {
      throw new Error('Uppladdningen avbröts. Försök igen.')
    }
    uploadId = result.uploadId
  }
  setStatus(`Alla ${imageCount} bilder uppladdade. Skickar…`)
  return {uploadId,imageCount}
}

function requestImage({id, isPrivate, request, code, freshData}, index, options) {
  const getKey = () => !isPrivate && freshData?.()?.openChat?.albumKeys?.[id]
  const fetchImage = (cacheOptions) => request(`/api/community?${isPrivate ? 'privateImage' : 'infoImage'}=${encodeURIComponent(id)}&index=${index}`,code,{...options,...cacheOptions,responseType:'blob'})
  return infoImageCache.load(getKey, index, options.signal, fetchImage)
}

// The message list requests only the cover unless an older album lacks one.
function useInfoImage({id, index, request, code, active, isPrivate, freshData}, host) {
  const [image,setImage] = useState(null)
  const [failed,setFailed] = useState(false)
  const filename = index === 'preview' ? 'preview.jpg' : `Simkoll-${id.slice(0,8)}-${index+1}.jpg`
  useEffect(()=>{
    if (!active || image || failed) return
    const controller = new AbortController()
    const {signal} = controller
    async function load() {
      try {
        const blob = await requestImage({id, isPrivate, request, code, freshData}, index, {signal})
        if (signal.aborted) return
        if (blob.type !== 'image/jpeg') throw new Error('image')
        const file = new File([blob],filename,{type:blob.type})
        setImage({file,src:URL.createObjectURL(file)})
      } catch { if (!signal.aborted) setFailed(true) }
    }
    if (!host || !window.IntersectionObserver) {
      void load()
      return ()=>controller.abort()
    }
    const observer = new IntersectionObserver(entries=>{
      if (entries.some(entry=>entry.isIntersecting)) { observer.disconnect(); void load() }
    }, {root:host.current.closest('.trainer-thread-log, .open-chat-messages'), rootMargin:'160px'})
    observer.observe(host.current)
    return ()=>{ observer.disconnect(); controller.abort() }
  },[active,code,failed,filename,host,id,image,index,isPrivate,request,freshData])
  useEffect(()=>()=>{ if (image) URL.revokeObjectURL(image.src) },[image])
  return { image, failed, retry:()=>setFailed(false), fail:()=>{setImage(null);setFailed(true)} }
}

function AlbumSlide({id, index, active, blob, preview, count, retry, fail}) {
  const [image,setImage] = useState(null)
  useEffect(()=>{
    if (!blob) { setImage(null); return }
    const file = new File([blob], `Simkoll-${id.slice(0,8)}-${index+1}.jpg`, {type:blob.type})
    const src = URL.createObjectURL(file)
    setImage({file,src})
    return () => URL.revokeObjectURL(src)
  },[blob,id,index])
  const [zoom, setZoom] = useState(false)
  const [error, setError] = useState('')
  useEffect(()=>{ if (!active) setZoom(false) },[active])
  if (blob === null) return <div className="info-image-loading">
    <button type="button" className="secondary-button" onClick={retry}>Försök hämta bilden igen</button>
  </div>
  if (!blob || !image) {
    const tiles = Math.min(count, 3)
    return <div className="info-image-loading" role="status">
      {preview && index < tiles && <img src={preview.src} alt="" style={tiles > 1
        ? {objectFit:'cover',objectPosition:`${index * 100/(tiles-1)}% center`} : undefined}/>}
      <span>Hämtar bild {index+1} av {count}…</span>
    </div>
  }
  const share = active && typeof navigator.share === 'function' && navigator.canShare?.({ files:[image.file] })
  async function save() {
    try { await navigator.share({ files:[image.file] }) }
    catch (err) { if (err.name!=='AbortError') setError('Det gick inte att dela. Välj Ladda ner istället.') }
  }
  return <>
    <div className="info-image-scroll" data-zoom={zoom}>
      <img src={image.src} alt={`Bild ${index+1} från tränarna`} decoding="async" draggable={false} onError={fail}/>
    </div>
    {active && <div className="info-image-actions">
      <button type="button" onClick={()=>setZoom(!zoom)} aria-pressed={zoom}>{zoom ? 'Anpassa' : 'Zooma in'}</button>
      {share && <button type="button" onClick={save}>Spara / dela</button>}
      <a href={image.src} download={image.file.name}>Ladda ner</a>
    </div>}
    {active && error && <p role="alert">{error}</p>}
  </>
}

function ImageViewer({ count, onClose, start, preview, ...props }) {
  const {id, isPrivate, request, code, freshData} = props
  const cache = useMemo(() => createAlbumLoader(count, async (index, options) => {
    if (index === start.index && start.image) return start.image.file
    return requestImage({id, isPrivate, request, code, freshData}, index, options)
  }), [count, start, id, isPrivate, request, code, freshData])
  useEffect(() => () => cache.clear(), [cache])
  const [index,setIndex] = useState(start.index)
  const [slides,setSlides] = useState({})
  const [attempt,setAttempt] = useState(0)
  const track = useRef(null)
  const position = useRef(start.index)

  useEffect(()=>{
    let active = true
    function ready(key, blob) {
      if (active) setSlides(previous => ({...previous, [key]:blob}))
    }
    // Mount the neighbours before the finger moves, keeping only three full images.
    setSlides(previous => Object.fromEntries(Object.entries(previous).filter(([key]) => Math.abs(key-index)<=1)))
    cache.show(index,ready).then(blob=>ready(index,blob),()=>ready(index,null))
    return ()=>{ active = false }
  },[index,cache,attempt])

  useEffect(()=>{
    const element = track.current
    let width = 0
    const align = () => {
      if (width === element.clientWidth) return
      width = element.clientWidth
      element.scrollLeft = position.current * width
    }
    align()
    if (!window.ResizeObserver) return
    const observer = new ResizeObserver(align)
    observer.observe(element)
    return ()=>observer.disconnect()
  },[])

  function move(delta) {
    const element = track.current
    element.scrollLeft = (position.current + delta) * element.clientWidth
  }
  function scroll(event) {
    const element = event.currentTarget
    if (!element.clientWidth) return
    const next = Math.max(0,Math.min(count-1,Math.round(element.scrollLeft / element.clientWidth)))
    if (position.current === next) return
    position.current = next
    setIndex(next)
  }
  useEffect(()=>{
    const keydown = event=>{
      if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
        event.preventDefault()
        move(event.key === 'ArrowRight' ? 1 : -1)
      }
    }
    window.addEventListener('keydown',keydown)
    return ()=>window.removeEventListener('keydown',keydown)
  },[count])
  return <ChatReadDialog title="Bild från tränarna" eyebrow={props.isPrivate ? 'Privat meddelande' : 'Tränarinfo'} className="info-image-viewer" closeLabel="Stäng bilden" onClose={onClose}>
    {count > 1 && <div className="info-album-nav">
      <button type="button" disabled={index===0} onClick={()=>move(-1)}>← Föregående</button>
      <strong aria-live="polite">{index+1} / {count}</strong>
      <button type="button" disabled={index===count-1} onClick={()=>move(1)}>Nästa →</button>
    </div>}
    <div className="info-album-track" onScroll={scroll} ref={track}>
      {Array.from({length:count},(_,i)=>
        <div className="info-album-slide" key={i} inert={i!==index}>
          {Math.abs(i-index)<=1 && <AlbumSlide id={id} index={i} count={count} active={i===index}
            blob={slides[i]} preview={preview}
            retry={()=>setAttempt(value=>value+1)}
            fail={()=>{ cache.remove(i); setSlides(previous=>({...previous,[i]:null})) }}/>}
        </div>)}
    </div>
  </ChatReadDialog>
}

function InfoImage({extra, onOpen, cover, tiles, ...props}) {
  const host = useRef(null)
  const original = useInfoImage({...props,active:props.active && cover.failed},host)
  const {image,failed,retry,fail} = cover.failed ? original : cover
  const strip = !cover.failed && tiles > 1
  const label = extra ? `Öppna bild ${props.index+1} och ${extra} till` : `Förstora bild ${props.index+1}`
  return <div ref={host}>
    <button type="button" aria-label={failed ? 'Försök hämta bilden igen' : label} aria-haspopup="dialog"
      disabled={!image && !failed} onClick={()=>failed ? retry() : onOpen({index:props.index,image:original.image})}>
      {failed ? 'Försök igen' : image ? <img src={image.src} alt="" decoding="async" onError={fail}
        style={strip ? {objectFit:'cover',objectPosition:`${props.index * 100/(tiles-1)}% center`} : undefined}/> : 'Hämtar…'}
      {extra>0 && image && <span className="info-album-extra">+{extra}</span>}
    </button>
  </div>
}

export function InfoImages(props) {
  const {item, code} = props
  if (!item.imageCount && !item.pendingImages?.length) return null
  return <Album key={JSON.stringify([code, Boolean(item.thread), item.id])} {...props}/>
}

function Album({ item, code, request, active, freshData, compact = false }) {
  const host = useRef(null)
  const props = {code,request,id:item.id,isPrivate:Boolean(item.thread),freshData}
  const cover = useInfoImage({...props,index:'preview',active:active && !!item.imageCount && !item.pendingImages?.length},host)
  const [start,setStart] = useState(null)
  useEffect(()=>{ if (!active) setStart(null) },[active])
  if (item.pendingImages?.length) return <div className="info-image-grid">{item.pendingImages.slice(0,3).map((src,i)=><img key={i} src={src} alt="Bifogad bild"/>)}</div>
  const count = item.imageCount
  const visible = Math.min(count, compact ? 1 : 3)
  return <>
    <div ref={host} className={compact ? 'info-image-grid info-home-thumbnail' : 'info-image-grid'}>{Array.from({length:visible},(_,index)=>
      <InfoImage key={index} {...props} cover={cover} tiles={Math.min(count,3)} index={index} active={active} extra={index===visible-1 ? count-visible : 0} onOpen={setStart}/>)}</div>
    {active && start && <ImageViewer {...props} preview={cover.image} count={count} start={start} onClose={()=>setStart(null)}/>}
  </>
}
