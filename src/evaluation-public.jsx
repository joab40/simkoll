import React, {useEffect, useState} from 'react'
import {createRoot} from 'react-dom/client'
import {evaluationVersion, cleanTicket, validTicket} from '../shared/evaluation.js'
import {publicEvaluation} from './evaluation-request.js'
import {EvaluationDialog} from './evaluation-survey.jsx'

function Survey() {
  const [state,setState]=useState('loading')
  const [ticket,setTicket]=useState('')
  const [invitation,setInvitation]=useState(null)
  const [busy,working]=useState(false)
  const [error,setError]=useState('')
  function check() {
    setState('loading')
    publicEvaluation().then(data=>setState(data.open===true?'open':'closed')).catch(()=>setState('error'))
  }
  useEffect(check,[])
  async function enter(e) {
    e.preventDefault()
    if (busy) return
    const code=cleanTicket(ticket)
    if (!validTicket(code)) {setError('Koden har 12 bokstäver och siffror. Titta på lappen igen.');return}
    working(true);setError('')
    try {
      const data=await publicEvaluation({action:'evaluation-redeem',version:evaluationVersion,ticket:code})
      if (data.invitation?.version!==evaluationVersion) throw new Error('Ladda om sidan för att hämta den senaste enkäten.')
      setInvitation({...data.invitation,ticket:code})
      setTicket('')
    } catch (e) {setError(e.message)}
    finally {working(false)}
  }
  return <section className="ev ev-welcome">
    <span className="ev-label">Simkoll · Utvärdering</span>
    <h1>Din upplevelse av Simkoll</h1>
    {state==='loading'&&<p role="status">Kontrollerar om enkäten är öppen…</p>}
    {state==='closed'&&<p>Enkäten är stängd för svar.</p>}
    {state==='error'&&<><p role="alert">Det gick inte att nå enkäten.</p><button className="ev-btn" onClick={check}>Försök igen</button></>}
    {state==='done'&&<p role="status">Tack! Du kan stänga sidan nu.</p>}
    {state==='open'&&!invitation&&<>
      <p>Vad vill du behålla eller ändra? Dina erfarenheter hjälper klubben att besluta om nästa termin.</p>
      <form onSubmit={enter} autoComplete="off">
        <label htmlFor="ev-code">Engångskoden på din lapp</label>
        <input id="ev-code" required type="text" maxLength={24} placeholder="XXXX-XXXX-XXXX" autoComplete="off"
          autoCapitalize="characters" spellCheck={false} value={ticket} onChange={e=>{setTicket(e.target.value);setError('')}}/>
        {error&&<p role="alert">{error}</p>}
        <button className="ev-cta" disabled={busy}>{busy?'Kontrollerar…':'Till frågorna →'}</button>
      </form>
      <p>Frivilligt · Cirka 5–7 minuter · Ingen inloggning</p>
      <small>Koden används först när du skickar dina svar.</small>
    </>}
    {invitation&&<EvaluationDialog invitation={invitation} onDismiss={sent=>{setInvitation(null);if(sent)setState('done')}}/>}
  </section>
}

createRoot(document.getElementById('evaluation')).render(<Survey/>)
