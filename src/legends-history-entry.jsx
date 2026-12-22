import React,{createContext,useContext,useState} from 'react'
import { createPortal } from 'react-dom'
import ChatReadDialog from './chat-read-dialog.jsx'
import { deferredPanel } from './deferred-panel.jsx'

export const HistoryContext=createContext(null)
export const RelayHistory=deferredPanel(()=>import('./legends-relay-history.jsx'),'Hämtar lagens utveckling…')

export function HistoryEntry(){
  const [open,setOpen]=useState(false)
  const source=useContext(HistoryContext)
  return <>
    <button className="km-arena-open km-history-open" type="button" onClick={()=>setOpen(true)} aria-haspopup="dialog">
      <svg viewBox="0 0 34 34" width="36" height="36" aria-hidden="true">
        <circle cx="17" cy="17" r="16" fill="#69edff"/>
        <path d="M7 22L14 15L19 19L27 10M20 10H27V17" fill="none" stroke="#052044" strokeWidth="2.6" strokeLinejoin="round"/>
      </svg>
      <span>Lagets utveckling<small>Historik, växlingar i 3D och gemensamma lagmål</small></span><b aria-hidden="true">→</b>
    </button>
    {open&&createPortal(<ChatReadDialog title="Lagets utveckling" eyebrow="Swim Legends · Lagkapper"
      className="km-arena-dialog" onClose={()=>setOpen(false)} closeLabel="Stäng lagets utveckling">
      <div className="lr-studio"><RelayHistory source={source}/></div>
    </ChatReadDialog>,document.body)}
  </>
}
