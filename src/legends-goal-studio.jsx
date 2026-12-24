import React,{useMemo,useState} from 'react'
import { defaultGoalRules,goalKinds,goalRulesError } from '../shared/legends-goal-rewards.js'
import { initial,presets,options } from '../shared/legends-player.js'
import { StudioBar,useStudioEditor } from './legends-studio-editor.jsx'
import { GoalCollection } from './legends-real-goals.jsx'

export default function GoalStudio(){
  const editor=useStudioEditor('goals',defaultGoalRules)
  const {value,change,busy}=editor
  const problem=goalRulesError(value)
  const [avatar,choose]=useState(4)
  const [count,setCount]=useState(3)
  const [step,select]=useState('goal_complete')
  const model=useMemo(()=>({...initial,...presets[avatar]}),[avatar])
  const patch=(id,key,n)=>change({...value,[id]:{...value[id],[key]:n===''?'':Number(n)}},id+key)
  return <section className="sc-game gr-studio">
    <header>
      <div className="gr-label">Swim Legends · Tränarvy</div>
      <h2>Målbonusar</h2>
      <p>Så blir framsteg i Simkoll till belöningar i spelet.</p>
    </header>
    <StudioBar editor={editor} problem={problem}/>
    <div className="gr-body">
      <div className="gr-columns">
        <div className="gr-list">
          <h3>Återkoppling i Simkoll</h3>
          <div className="gr-rule"><small>Steg</small><small>Mynt</small><small>XP</small><small>Energi</small></div>
          {Object.entries(goalKinds).map(([id,k])=><div key={id} className="gr-rule" data-active={step===id}>
            <button type="button" aria-pressed={step===id} onClick={()=>select(id)}>{k.label}</button>
            <b>{k.points}</b>
            {['xp','energy'].map((key,i)=><input key={key} type="number" min="0" max={i?50:100} step="1"
              aria-label={k.label+' '+(i?'energi':'XP')} disabled={busy} value={value[id][key]} onFocus={()=>select(id)}
              onChange={e=>patch(id,key,e.target.value)}/>)}
          </div>)}
          <p>Mynt följer poängen i Min nivå. XP och energi ges en gång per steg och mål. Publicering gäller kommande återkoppling.</p>
        </div>
        <div className="gr-list gr-test">
          <div className="gr-label">Tränartest · Exempel</div>
          <h3>{goalKinds[step].label}</h3>
          <div className="gr-totals" role="status"><strong>+{goalKinds[step].points} mynt</strong>
            <b>+{value[step].xp||0} XP</b><b>+{value[step].energy||0} energi</b>
          </div>
          <p>{step==='goal_complete'?'★ Ett klart mål ger också ett målmärke.':'Simmaren får ett målmärke när du bekräftar hela målet.'} Alla typer av mål räknas lika.</p>
          <label>Grundfigur<select value={avatar} onChange={e=>choose(Number(e.target.value))}>
            {options.avatar.map((name,i)=><option key={i} value={i}>{name}</option>)}
          </select></label>
          <label>Målmärken<select value={count} onChange={e=>setCount(Number(e.target.value))}>
            {Array.from({length:11},(_,n)=><option key={n} value={n}>{n} st</option>)}
          </select></label>
          <p>Testet använder inga personliga mål och delar inte ut poäng.</p>
        </div>
      </div>
      <GoalCollection key={count} model={model} count={count} preview/>
    </div>
  </section>
}
