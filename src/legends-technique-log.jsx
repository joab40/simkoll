import React,{useState} from 'react'
import { lessonLength,lessonPercent,tenths } from '../shared/legends-learning.js'
import { strokeName } from '../shared/legends-player.js'
import { cue } from './legends-cues.js'
import './legends-technique-log.css'

const when=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Stockholm',dateStyle:'medium',timeStyle:'short'})
const source={special:'Specialträning',coach:'Träna med coach',turn:'Vändning',breakout:'Uppgång',sprint:'Startträning',trial:'Testlopp med energi'}
const number=n=>n.toLocaleString('sv-SE')
const recent=lesson=>lesson.uses.at(-1)?.at??lesson.at

function Lesson({lesson,visit,disabled}){
  const {stroke,part,peer,learner,remaining,at,automatic,uses}=lesson
  const [name,,steps]=cue(stroke,part)
  const earned=tenths(uses.reduce((sum,use)=>sum+use.extra,0))
  const options={stroke,part}
  return <article className="sl-lesson">
    <div className="sl-lesson-head">
      <strong>{learner&&learner+' · '}{name}</strong>
      <b>{remaining?'+'+lessonPercent+' % Gainz':'Bonus klar'}</b>
    </div>
    <div>{strokeName(stroke)} · Tips från {peer||'en klubbkompis'}</div>
    <div className="sl-lesson-meter" aria-hidden="true">
      {Array.from({length:lessonLength},(_,i)=><i key={i} data-used={i<uses.length}/>)}
    </div>
    <div className="sl-lesson-meta">{remaining} av {lessonLength} bonuspass kvar · +{number(earned)} Gainz hittills</div>
    <details className="sl-lesson-history">
      <summary>Visa historik · {when.format(at)}</summary>
      <ol>
        <li><b>{automatic?'Automatiskt samtal':'Livesamtal'} i Klubbrummet</b>
          <div>{steps.join(' → ')}</div>
          <div>Tipset sparades. Träning med energi ger bonusen.</div>
        </li>
        {uses.map(({at,kind,base,extra},i)=><li key={i}>
          <b>Pass {i+1} · {source[kind]} · {when.format(at)}</b>
          <div>{number(base)} Gainz i grundbelöning × {lessonPercent} % = <strong>+{number(extra)} Gainz</strong> i momentet.</div>
        </li>)}
      </ol>
    </details>
    {visit&&<div className="sl-answers">
      <button type="button" disabled={disabled} onClick={()=>visit({screen:'special',options:{...options,free:true}})}>Öva gratis</button>
      <button type="button" disabled={disabled} onClick={()=>visit({screen:'special',options})}>Till {name.toLowerCase()} →</button>
    </div>}
  </article>
}

export default function TechniqueLog({lessons,visit,disabled}){
  const [player,select]=useState('')
  const players=new Set(lessons?.map(l=>l.learner))
  const visible=(lessons||[]).filter(l=>!players.has(player)||l.learner===player)
    .sort((a,b)=>recent(b)-recent(a))
  if(visit&&!visible.length)return null
  return <details className={'sl-learning '+(visit?'sl-learning-own':'sl-learning-coach')}>
    <summary>{visit?'Mitt teknikminne':'Lärandelogg'} · {lessons?.length??'–'} tips</summary>
    {lessons===null?<div role="alert">Kunde inte läsa loggen. Välj Hämta aktuella värden.</div>:!lessons?.length?
      <div>Här visas deltagarnas första tekniktips och bonusen för varje genomfört pass.</div>:<>
      <div>Första tipset per simsätt och moment ger {lessonPercent} % extra Gainz i momentet på tre pass med energi. Gratisövningar räknas inte. Tekniken finns kvar efter bonuspassen.</div>
      {!visit&&players.size>1&&<label>Visa logg för
        <select value={players.has(player)?player:''} onChange={e=>select(e.target.value)}>
          <option value="">Alla deltagare</option>
          {[...players].sort().map(p=><option key={p}>{p}</option>)}
        </select>
      </label>}
      {visible.map(lesson=><Lesson key={[lesson.learner,lesson.stroke,lesson.part,lesson.at].join('/')} {...{lesson,visit,disabled}}/>)}
    </>}
  </details>
}
