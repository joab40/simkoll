import React from 'react'
import { classes } from '../shared/legends-record-book.js'
import { kmTime } from '../shared/legends-km-engine.js'
import { chaseTiming } from '../shared/legends-chase.js'
import { gapText,hundredths } from '../shared/legends-trial-analysis.js'
import './legends-chase.css'

export function ChasePicker({targets,selected,category,choose,busy,best}){
  return <section className="rc-pick">
    <div className="pb-between">
      <div><span className="pb-eyebrow">Bana 5 · Rekordspöket</span><h3>Välj rekord</h3></div>
      <div className="pb-actions" role="group" aria-label="Rekordklass">
        {classes.map(c=><button type="button" key={c} aria-pressed={category===c}
          disabled={busy} onClick={()=>choose({category:c})}>{c}</button>)}
      </div>
    </div>
    <div className="rc-grid" role="group" aria-label="Rekord att utmana">
      {targets.map(({id,color,label,total})=><button key={id} type="button" disabled={busy||!total}
        style={{'--rk':color}} aria-pressed={id===selected?.id} onClick={()=>choose({level:id})}>
        <span><b>{id}</b> {label}</span>
        <strong>{total?kmTime(total):'Saknas'}</strong>
      </button>)}
      <div><span>Bana 4 · Mitt PB</span><strong>{best?kmTime(best.total):'–'}</strong></div>
    </div>
    <div className="rc-target" aria-live="polite">
      {selected?<><div className="pb-between">
        <b>{selected.label} · {category}</b>
        <strong>{kmTime(selected.total)}</strong>
      </div>
      <p>Spöket simmar på tiden i Rekordboken med spelets bästa teknik. Jämför i slowmotion efter loppet.
        {' '}{selected.splits.length?'Sparade mellantider används. ':''}Saknade mellantider simuleras.</p>
      </>:<p>Inga rekord i den här klassen. Välj en annan gren, bassäng eller klass.</p>}
    </div>
  </section>
}

export function ChaseReport({race,moments,play}){
  const {chase}=race
  return <section className="rc-report">
    <div className="pb-between"><h3>Jämför i slowmotion</h3><span className="pb-eyebrow">3D · ¼ fart</span></div>
    <p>Välj ett moment. Jämför från samma startsignal, på samma sträcka eller vid samma vägg.</p>
    <div className="rc-row rc-legend"><span>Moment</span><span>Du</span><span>{chase.id}</span><span>Skillnad</span></div>
    <div className="rc-list">
      {moments.map(item=><button type="button" className="rc-row" key={item.anchor} onClick={()=>play(item)}>
        <span>{item.label}<small>{item.part}</small></span>
        <span>{hundredths(item.times[0])}</span><span>{hundredths(item.times[1])}</span>
        <b data-sign={Math.sign(item.delta)}>{gapText(item.delta)}</b>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
          <circle cx="12" cy="12" r="10"/><path d="M10 8l6 4-6 4z" fill="currentColor"/>
        </svg>
        <small>{item.kind==='swim'?'Vid '+item.anchor+' m · ≈ '+gapText(item.gap):
          item.index?'Vid väggen · '+kmTime(item.marks[0])+' / '+(item.estimated?'≈ ':'')+kmTime(item.marks[1])+' · '+gapText(item.gap):
          'Reaktion · '+race.swimmers.map(p=>hundredths(p.reactions[0])).join(' / ')+' s'}</small>
      </button>)}
    </div>
    <p>Momenten visar simulerad tid i sekunder. Plus betyder att du tog längre tid än spöket.
      {' '}{chaseTiming(chase)} ≈ betyder simulerad passering.</p>
  </section>
}
