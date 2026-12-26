import { StageTrack } from './legends-stages.jsx'
import React,{useState} from 'react'
import { xpForLevel } from '../shared/legends-levels.js'
import { gameXp } from './legends-graphics/development.js'
import { useComparisonClock,useComparisonFigure } from './legends-comparison.js'
import { usePublished } from './legends-studio-context.js'
import { defaultEnergyRules,weeklySources,energySources } from '../shared/legends-energy.js'
import { stages } from '../shared/legends-pacing.js'
import { strokeName } from '../shared/legends-player.js'
import { activeGoal } from '../shared/legends-forecast.js'
import { GoalPicker } from './legends-goal-picker.jsx'
import './legends-journey.css'

const poses=['wave','streamline','idle','cheer']
function GuideAvatar({player,step,progress}){
  const [playing,toggle]=useState(()=>!window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const clock=useComparisonClock(poses[step],playing,false,40)
  const {ref,artist,retry}=useComparisonFigure(clock,player.model,progress.display)
  return <div className="journey-scene">
    <canvas ref={ref} aria-label={player.nickname} role="img"/>
    {artist===false?<button type="button" onClick={retry}>Ladda om avatar</button>:
      <button type="button" onClick={()=>toggle(!playing)} aria-label={playing?'Pausa avataren':'Starta avatarens rörelse'}>{playing?'Ⅱ':'▶'}</button>}
  </div>
}

export function Journey({player,progress,go,trainingRules,Icon,session}){
  const [step,choose]=useState(0)
  const energy=usePublished('energy')?.value||defaultEnergyRules
  const cost=trainingRules.start
  const bonus=weeklySources.filter(id=>energy[id]>0)
  const favorite=player.model.favoriteStroke
  const pages=[
    ['Välkommen till Swim Legends','Hej, '+player.nickname+'!',
      'Här simmar du med din egen avatar. Testa olika lopp och följ dina framsteg. Du väljer själv vad du vill bli bättre på.',
      [['water',favorite?strokeName(favorite)+' är din specialitet':'Du kan prova alla simsätt'],['edit','Byt stil när du vill. Utseendet påverkar inte farten.']]],
    ['Träna smart','Från energi till XP',
      'Använd energi för att träna. Gainz visar vad du har övat på. XP höjer din nivå. Lämna träningsrutan tom om du vill öva gratis utan belöning.',
      [['bolt','En träningsstart på 25 m'],['target','Nivå 2 vid '+xpForLevel(2,progress.levels)+' XP. Se dina nivåbonusar under Min utveckling.']]],
    ['Simkoll','Din vecka räknas',
      'Planera veckan med din tränare och registrera dina pass i Simkoll. Du får energi i spelet när du följer din egen plan. Vila är också en del av träningen.',
      [['bolt',energy.daily?'Du får '+energy.daily+' energi per dag.':'Du kan få energi när du genomför dina planerade pass.'],
        ['clock',bonus.length?'Veckobonus · '+bonus.map(id=>energySources[id].label+' +'+energy[id]).join(' · '):'Du kan spara energin till en annan dag.']]],
    ['Din egen väg','Vad vill du göra?',
      'Din avatar ger tips utifrån ditt val. Du kan byta mål när du vill under Min utveckling.'],
  ]
  const [title,headline,description,items]=pages[step]
  const last=step===pages.length-1
  return <section className="journey" aria-label="Din resa i Swim Legends">
    <GuideAvatar {...{player,progress,step}}/>
    <div className="sc-panel">
      <div className="sc-caption">Din resa · {step+1} / 4
        <button type="button" onClick={()=>go('home')}>{last?'Till simhallen':'Hoppa över'}</button>
      </div>
      <div className="sc-steps">{pages.map(([label],i)=><i key={label} className={i<=step?'active':''}/>)}</div>
      <div key={step} className="journey-text" aria-live="polite">
        <b>{title}</b><h2>{headline}</h2><p>{description}</p>
        {last?<GoalPicker model={player.model} goal={activeGoal(progress.data?.now,favorite)} stage={progress.now?.stage}
          session={session} done={()=>go('home')} cancel={()=>go('home')}/>:<div className="journey-notes">
          {items.map(([symbol,text],i)=><div key={symbol}><Icon name={symbol}/>
            <span>{text}{step===1&&!i&&<strong>−{cost.energy} energi → +{cost.gainz} Gainz · +{gameXp(cost.gainz).toLocaleString('sv-SE')} XP</strong>}</span>
          </div>)}
        </div>}
      </div>
      <div className="journey-nav">
        {step>0&&<button type="button" aria-label="Bakåt" onClick={()=>choose(step-1)}>←</button>}
        {!last&&<button className="sc-primary" type="button" onClick={()=>choose(step+1)}>Nästa <span>→</span></button>}
      </div>
    </div>
  </section>
}

export function CareerPath({now,levels,train}){
  const {label,focus}=now.profile
  return <section className="journey-path">
    <div className="lp-heading"><h3>Min simmarkarriär</h3><span>Träningsprofil · <b>{label}</b></span></div>
    <StageTrack now={now} levels={levels}/>
    <p>Varje klass har egna personbästan i Mina PB och en ny lagjacka i Avatarstudion. Ditt bästa lopp genom hela karriären följer med.</p>
    <div className="lp-heading"><h3>Mina titlar</h3></div>
    <ol>{stages.map(([level,title],i)=>{
      const active=now.level>=level&&(!stages[i+1]||now.level<stages[i+1][0])
      return <li key={level} data-done={level<=now.level} aria-current={active?'step':undefined}>
        <strong>{level<=now.level&&!active?'✓ ':''}{level}{i===stages.length-1?'+':''}</strong>{title}</li>
    })}</ol>
    <p>Din nivå visar hur länge och flitigt du har spelat. Du kan fortsätta efter nivå 151. Titlarna gäller bara i spelet.</p>
    <div className="journey-bias" role="img" aria-label={'Träningsprofil med tyngdpunkt på '+label}>
      <i style={{left:50-focus*.48+'%'}}/>
    </div>
    <div className="lp-heading"><span>Sprint</span><span>Allround</span><span>Distans</span></div>
    <p>{focus>=25?'Du tränar mest fart. Lägg till distanspass för att orka hålla farten hela vägen.':
      focus<=-25?'Du har satsat på uthållighet. Prova explosiva starter om du vill bli snabbare på korta lopp.':
      'Vill du bli snabb på 50 m? Träna starter. Vill du orka 400 m? Prova distanspass.'} Din träning i Simkoll och i spelet formar profilen.</p>
    <button type="button" onClick={train}>Till Träningscenter →</button>
  </section>
}
