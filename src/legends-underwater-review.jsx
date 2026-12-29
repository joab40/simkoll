import React,{useMemo,useState} from 'react'
import { strokeName } from '../shared/legends-player.js'
import { strokes } from '../shared/legends-special.js'
import { breakoutRules } from '../shared/legends-rhythm.js'
import { progressUnderwaterLevel } from '../shared/legends-underwater.js'
import { drillFlow } from './legends-arena/breakout.js'
import { usePublished } from './legends-studio-context.js'
import { speedLabel } from './legends-turn-playback.jsx'
import UnderwaterPlayback from './legends-underwater-playback.jsx'

const date=new Intl.DateTimeFormat('sv-SE',{day:'numeric',month:'short',year:'numeric',timeZone:'Europe/Stockholm'})

export default function UnderwaterReview({model,growth,now,firstBreakouts,trainBreakout,open,toggle}){
  const [stroke,setStroke]=useState(()=>strokes.find(s=>firstBreakouts?.[s])||
    (strokes.includes(model.favoriteStroke)?model.favoriteStroke:'freestyle'))
  const [choice,choose]=useState('first')
  const swimmer=useMemo(()=>({...model,careerGrowth:growth}),[model,growth])
  const settings=usePublished('technique')?.value?.[stroke]
  const saved=firstBreakouts?.[stroke]
  const level=progressUnderwaterLevel(now,stroke)
  // There are no historical per-stroke totals before this feature. Use an
  // explicit baseline instead of guessing them from the selected week.
  const options=[['base','Grundnivå',0],...(saved?[['first','Första',saved.underLevel]]:[]),['elite','Elit',100]]
  const [selected,label,against]=options.find(([key])=>key===choice)||options[0]
  const rules=breakoutRules(stroke,false)
  const flows=[against,level].map(n=>drillFlow(rules,rules.targets,n,settings))
  const rows=[[rules.breast?'Bröstbenspark':'Sista kicken',f=>speedLabel(f.kickSpeed)],
    ['Första taget',f=>speedLabel(f.firstSpeed)],['Fart kvar',f=>f.kept+' %']]
  return <section className="lp-flight" aria-label="Min uppgång">
    <div className="lp-flight-head">
      <div>
        <small>Undervattensnivå · {strokeName(stroke)}</small>
        <h3>Min uppgång <strong>{level} / 100</strong></h3>
      </div>
      <button type="button" aria-expanded={open} onClick={toggle} aria-label={(open?'Stäng 3D':'Jämför i slowmotion')+' · Min uppgång'}>
        {open?'Stäng 3D':'Jämför i slowmotion'}</button>
    </div>
    {open&&<>
      <div className="turn-strokes" role="group" aria-label="Välj simsätt för uppgången">
        {strokes.map(key=><button type="button" key={key} aria-pressed={key===stroke} onClick={()=>setStroke(key)}>
          {strokeName(key)}</button>)}
      </div>
      <div className="lp-flight-review">
        <div className="lp-flight-notes">
          <div className="lp-flight-modes under-modes" role="group" aria-label="Jämför dagens uppgång med">
            {options.map(([key,title,points])=><button type="button" key={key} aria-pressed={key===selected} onClick={()=>choose(key)}>
              {title}<b>{points} p</b>
            </button>)}
          </div>
          <table className="turn-comparison">
            <thead><tr><th>Simulerad fart</th><th>{label}</th><th>Idag</th></tr></thead>
            <tbody>{rows.map(([name,read])=><tr key={name}><th scope="row">{name}</th>
              {flows.map((flow,i)=><td key={i}>{read(flow)}</td>)}</tr>)}</tbody>
          </table>
          <p className="lp-flight-cue">Samma frånskjut och fyra perfekta tryck. Pausa vid sista bensparken och gå vidare till första taget för att jämföra farten.</p>
          <p>{saved?'Första nivån sparades '+date.format(saved.at)+'.':'Första nivån sparas när du klarar Uppgången i '+strokeName(stroke).toLowerCase()+'.'}
            {' '}Jämförelsen använder dagens inställningar och gäller oavsett vald period.</p>
          <p>Träna undervattensarbete, benspark och tajming i det här simsättet. Teknik och vattenläge hjälper i alla fyra.</p>
          {trainBreakout&&<button type="button" className="sc-quiet" onClick={()=>trainBreakout(stroke)}>Träna i Uppgången →</button>}
        </div>
        <UnderwaterPlayback key={stroke} model={swimmer} {...{stroke,settings,level,against,label}}/>
      </div>
    </>}
  </section>
}
