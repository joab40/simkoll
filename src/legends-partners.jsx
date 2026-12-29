import React,{useEffect,useState} from 'react'
import { choosePartner,strokeForLeg } from './legends-relay.js'
import { strokeName } from '../shared/legends-player.js'
import { Illustration } from './legends-illustration.jsx'
import './legends-partners.css'

// Ephemeral practice selection. No teammate IDs are sent to a race, saved in
// local storage, or applied to the coach's team. Only use the shared roster.
export default function Partners({player,save,mates,choose,event,expanded=false,club}){
  const [open,toggle]=useState(expanded)
  const [list,set]=useState(null)
  const [failed,fail]=useState(false)
  const [attempt,retry]=useState(0)
  const gameId=player.gameId
  useEffect(()=>{
    if(!open)return
    let current=true
    async function read(){
      set(null)
      fail(false)
      try{
        const data=save?await save({action:'club-open',offset:0,gameId}):
          (await import('./legends-club-demo.js')).practiceClub(player)
        if(!current)return
        const options=data.me?data.people.filter(p=>p.id!==data.me&&(save||p.nickname!==player.nickname)):[]
        set({options,joined:!!data.me,beta:data.betaAcross,across:data.sharing?.friends,group:data.group})
        if(mates.some(p=>p&&!options.some(o=>o.id===p.id)))choose(mates.map(p=>options.find(o=>o.id===p?.id)))
      }catch{if(current)fail(true)}
    }
    read()
    return ()=>{current=false}
  },[open,attempt,gameId])
  const count=mates.filter(Boolean).length
  function select(index,id){
    const partner=list.options.find(p=>p.id===id)
    choose(choosePartner(mates,index,partner))
  }
  return <section className="tw-team" aria-label="Mitt övningslag">
    <button type="button" aria-expanded={open} onClick={()=>toggle(!open)}>
      <span>{open?'Ditt övningslag':'Välj lagkompisar'} · {count} / 3</span><b>{open?'−':'+'}</b>
    </button>
    {open&&<>
      {failed?<button type="button" onClick={()=>retry(attempt+1)}>Kunde inte hämta gruppen · Försök igen</button>:
        !list?<small role="status">Hämtar lagkompisar…</small>:list.options.length?<>
          <small>{!save&&'Exempelgrupp · '}Du startar. Välj vilka som tar de andra sträckorna. Väljer du samma kompis igen byter de plats.</small>
          <div className="tw-legs">
            {mates.map((p,i)=><label key={i}>
              <span>{p?<Illustration model={p.model} view="face"/>:i+2}</span>
              <b>{event==='medley'?(i+2)+' · '+strokeName(strokeForLeg(event,i+1)):'Sträcka '+(i+2)}</b>
              <select aria-label={'Sträcka '+(i+2)} value={p?.id||''} onChange={e=>select(i,e.target.value)}>
                <option value="">Övningssimmare</option>
                {list.options.map(o=><option key={o.id} value={o.id}>{o.nickname}{o.otherGroup&&' · '+o.otherGroup} · Nivå {o.level}</option>)}
              </select>
            </label>)}
          </div>
          <small>Bara ditt övningslag ändras. Kompisarnas energi och tränarens lag påverkas inte.</small>
        </>:<>
          <small>{list.joined?'Inga lagkompisar är synliga just nu. Du kan simma med övningssimmare.':'Gå med i Klubbrummet för att välja lagkompisar. Du kan alltid använda övningssimmare.'}</small>
          {!list.joined&&club&&<button type="button" onClick={club}>Till Klubbrummet →</button>}
        </>}
      {save&&list?.joined&&typeof list.across==='boolean'&&<div className="tw-visibility">
        <small>
          <strong>{list.across?'Hela klubben':list.beta?'Din grupp och betagruppen':'Bara din grupp'+(list.group?' · '+list.group:'')}</strong>
          {list.beta?'Tränaren har öppnat övningslag för betagruppen. Du kan välja de andra i testet direkt.':
            list.across?'Du ser också kompisar i andra grupper som har valt att synas.':
            'För att välja en kompis från en annan grupp behöver ni båda slå på ”Visa min avatar för andra träningsgrupper”.'}
        </small>
        {club&&<button type="button" onClick={club}>Min synlighet i klubben →</button>}
        <button type="button" onClick={()=>retry(n=>n+1)}>Uppdatera listan</button>
      </div>}
      {!!count&&<button type="button" onClick={()=>choose([null,null,null])}>Återställ övningslaget</button>}
    </>}
  </section>
}
