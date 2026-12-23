import React, { useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { deferredPanel } from './deferred-panel.jsx'
import { Illustration } from './legends-illustration.jsx'
import './legends-face-editor.css'

const FaceStudio=deferredPanel(()=>import('./legends-face-studio.jsx'),'Öppnar ansiktsstudion…')
const hints={
  create:'Ansiktet sparas när du skapar din simmare.',
  edit:'Välj Spara ändringar i sista steget.',
  studio:'Välj sedan Spara ändringar i Avatarstudion.',
  coach:'Gäller bara din lokala testfigur.',
}

function Editor({model,hint,onApply,onCancel}){
  const dialog=useRef(null)
  useLayoutEffect(()=>{
    const node=dialog.current
    const previous=document.body.style.overflow
    document.body.style.overflow='hidden'
    node.showModal()
    return ()=>{
      node.close()
      document.body.style.overflow=previous
    }
  },[])
  return createPortal(<dialog ref={dialog} className="fs-dialog" aria-label="Mitt ansikte"
    onCancel={event=>{event.preventDefault();event.stopPropagation();onCancel()}}>
    <FaceStudio player={model} {...{hint,onApply,onCancel}}/>
  </dialog>,document.body)
}

export function FaceButton({model,change,mode,onView}){
  const [open,setOpen]=useState(false)
  const [applied,setApplied]=useState(null)
  const edited=applied && applied.face===model.face && applied.eyes===model.eyes
  function apply(next){
    change(next)
    onView?.('face')
    setApplied(next)
    setOpen(false)
  }
  return <>
    <button type="button" className="fs-open" aria-label="Mitt ansikte" aria-haspopup="dialog" onClick={()=>setOpen(true)}>
      <Illustration model={{...model,goggles:0,cap:0}} view="face"/>
      <span>Mitt ansikte<small role="status">{edited?hints[mode]:'Form, ögon, näsa och fler detaljer'}</small></span>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true">
        <path d="M4 16 16 4a2 2 0 0 1 4 4L8 20H4ZM14 6l4 4"/>
      </svg>
    </button>
    {open && <Editor model={model} hint={hints[mode]} onApply={apply} onCancel={()=>setOpen(false)}/>}
  </>
}
