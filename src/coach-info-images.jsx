import React, { useEffect, useRef, useState } from 'react'
import { maxInfoImages, maxInfoImageBytes } from '../shared/coach-info-images.js'
import ChatReadDialog from './chat-read-dialog.jsx'
import './coach-info-images.css'

// Re-encode locally before upload. This also removes the original name and GPS metadata.
async function prepareImage(file) {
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
      const data = canvas.toDataURL('image/jpeg',quality)
      if (data.startsWith('data:image/jpeg;base64,') && data.length-23 <= maxInfoImageBytes*4/3) return data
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
    if (files.length+images.length>maxInfoImages) return setStatus('Du kan bifoga upp till tre bilder per meddelande.')
    onStart()
    busy.current = true
    setPreparing(true)
    setStatus('Förbereder bilder…')
    try {
      const prepared = []
      for (const file of files) prepared.push(await prepareImage(file))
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

export function ImagePicker({ attachments, sending }) {
  const input = useRef(null)
  const disabled = sending || attachments.preparing || attachments.images.length>=maxInfoImages
  return <div className="info-image-picker">
    <input hidden ref={input} type="file" accept="image/*" multiple disabled={disabled} onChange={event=>{
      const files = Array.from(event.target.files)
      event.target.value = ''
      void attachments.add(files)
    }}/>
    <button type="button" disabled={disabled} aria-busy={attachments.preparing} aria-label="Bifoga bilder" title="Välj upp till tre bilder eller klistra in i textfältet" onClick={()=>input.current.click()}>
      <svg width="20" height="20" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
        <rect x="3" y="3" width="18" height="18" rx="4"/><circle cx="8.5" cy="8.5" r="1.6"/><path d="m3 17 5-4 3 2 5-5 5 5"/>
      </svg> Bild
    </button>
  </div>
}

export function DraftImages({ attachments, sending }) {
  if (!attachments.images.length || sending) return null
  return <div className="info-image-draft">
    {attachments.images.map((src,i)=><button type="button" key={i} aria-label={`Ta bort bild ${i+1}`} disabled={attachments.preparing} onClick={()=>attachments.remove(i)}>
      <img src={src} alt=""/><span aria-hidden="true">×</span>
    </button>)}
    <small>{attachments.images.length} / {maxInfoImages}</small>
  </div>
}

function ImageViewer({ image, filename, onClose }) {
  const [zoom, setZoom] = useState(false)
  const [error, setError] = useState('')
  const share = typeof navigator.share === 'function' && navigator.canShare?.({ files:[image.file] })
  async function save() {
    try { await navigator.share({ files:[image.file] }) }
    catch (err) { if (err.name!=='AbortError') setError('Det gick inte att dela. Välj Ladda ner istället.') }
  }
  return <ChatReadDialog title="Bild från tränarna" eyebrow="Tränarinfo" className="info-image-viewer" closeLabel="Stäng bilden" onClose={onClose}>
    <div className="info-image-scroll" data-zoom={zoom}>
      <img src={image.src} alt="Bifogad bild från tränarna"/>
    </div>
    <div className="info-image-actions">
      <button type="button" onClick={()=>setZoom(!zoom)} aria-pressed={zoom}>{zoom ? 'Anpassa' : 'Zooma in'}</button>
      {share && <button type="button" onClick={save}>Spara / dela</button>}
      <a href={image.src} download={filename}>Ladda ner</a>
    </div>
    {error && <p role="alert">{error}</p>}
  </ChatReadDialog>
}

function InfoImage({ id, index, request, code, active }) {
  const host = useRef(null)
  const [image,setImage] = useState(null)
  const [failed,setFailed] = useState(false)
  const [open,setOpen] = useState(false)
  const filename = `Simkoll-${id.slice(0,8)}-${index+1}.jpg`
  useEffect(()=>{
    if (!active || image || failed) return
    const controller = new AbortController()
    const {signal} = controller
    async function load() {
      try {
        const blob = await request(`/api/community?infoImage=${encodeURIComponent(id)}&index=${index}`,code,{signal,responseType:'blob'})
        if (signal.aborted) return
        if (blob.type !== 'image/jpeg') throw new Error('image')
        const file = new File([blob],filename,{type:blob.type})
        setImage({file,src:URL.createObjectURL(file)})
      } catch { if (!signal.aborted) setFailed(true) }
    }
    if (!window.IntersectionObserver) {
      void load()
      return ()=>controller.abort()
    }
    const observer = new IntersectionObserver(entries=>{
      if (entries.some(entry=>entry.isIntersecting)) { observer.disconnect(); void load() }
    }, {root:host.current.closest('.open-chat-messages'), rootMargin:'160px'})
    observer.observe(host.current)
    return ()=>{ observer.disconnect(); controller.abort() }
  },[active,code,failed,filename,id,image,index,request])
  useEffect(()=>()=>{ if (image) URL.revokeObjectURL(image.src) },[image])
  return <div ref={host}>
    <button type="button" aria-label={failed ? 'Försök hämta bilden igen' : `Förstora bild ${index+1}`} aria-haspopup="dialog"
      disabled={!image && !failed} onClick={()=>failed ? setFailed(false) : setOpen(true)}>
      {failed ? 'Försök igen' : image ? <img src={image.src} alt="" decoding="async" onError={()=>{setImage(null);setFailed(true)}}/> : 'Hämtar…'}
    </button>
    {active && open && image && <ImageViewer image={image} filename={filename} onClose={()=>setOpen(false)}/>}
  </div>
}

export function InfoImages({ item, code, request, active }) {
  if (item.pendingImages?.length) return <div className="info-image-grid">{item.pendingImages.map((src,i)=><img key={i} src={src} alt="Bifogad bild"/>)}</div>
  if (!item.imageCount) return null
  return <div className="info-image-grid">{Array.from({length:item.imageCount},(_,index)=>
    <InfoImage key={index} id={item.id} {...{code,request,index,active}}/>)}</div>
}
