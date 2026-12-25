import React, { useLayoutEffect, useRef, useState } from 'react'
import { deferredPanel } from './deferred-panel.jsx'
import { initial, options, presets } from '../shared/legends-player.js'
import { Illustration } from './legends-illustration.jsx'
import { Salon } from './legends-salon.jsx'
import { FaceButton } from './legends-face-editor.jsx'
import { Studio, StudioFigure, PortraitControls } from './legends-studio-figures.jsx'
import { expressiveModel } from './legends-graphics/expression.js'
import { references, matchReference, lineupOrder } from './legends-graphics/references.js'
import './legends-graphics-studio.css'

const LegendsAvatar = deferredPanel(() => import('./legends-avatar.jsx'), 'Hämtar avatarstudion…')
const LeoPrototype = deferredPanel(() => import('./legends-leo.jsx'), 'Hämtar Leo…')
const DavidPrototype = deferredPanel(() => import('./legends-david.jsx'), 'Hämtar David…')
const FaceStudio = deferredPanel(() => import('./legends-face-studio.jsx'), 'Hämtar Ansiktsstudion…')
const AnimationStudio = deferredPanel(() => import('./legends-animation.jsx'), 'Hämtar Animationsstudion…')
const DevelopmentStudio = deferredPanel(() => import('./legends-development.jsx'), 'Hämtar Utvecklingsstudion…')
const TechniqueStudio = deferredPanel(() => import('./legends-technique.jsx'), 'Hämtar Simteknikstudion…')
const ArenaStudio = deferredPanel(() => import('./legends-arena.jsx'), 'Hämtar Arenastudion…')
const NovaPrototype = deferredPanel(() => import('./legends-nova.jsx'), 'Hämtar Nova…')

const tools = [
  ['studio', 'Avatarstudio', 'Kläder, frisyrer och utrustning', 'M16 21v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2M14 7a4.5 4.5 0 1 1-9 0 4.5 4.5 0 1 1 9 0ZM19 8v6m-3-3h6'],
  ['face', 'Ansiktsstudio', 'Prova ansiktsdrag på alla fem grundfigurer', 'M3 8V5a2 2 0 0 1 2-2h3m8 0h3a2 2 0 0 1 2 2v3M3 16v3a2 2 0 0 0 2 2h3m8 0h3a2 2 0 0 0 2-2v-3M8 9v2m8-2v2m-8 3q4 5 8 0'],
  ['animation', 'Animationsstudio', 'Rörelser, slowmotion och bildrutor', 'M4 3h16q1 0 1 1v16q0 1-1 1H4q-1 0-1-1V4q0-1 1-1ZM3 7h18M3 17h18M8 3v4m8-4v4M8 17v4m8-4v4M11 10l3 2-3 2z'],
  ['technique', 'Simteknikstudio', 'Jämför rytm, andning och benspark i 3D', 'M2 17q2 2 5 0t5 0 5 0 5 0M2 21q2 2 5 0t5 0 5 0 5 0M4 14l6-5-4-4 3-2 7 7-5 4M20 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z'],
  ['development', 'Utvecklingsstudio', 'Simulera upp till 24 månaders träning', 'M3 3v17h18M7 14l5-6 3.5 3.5L21 5M16 5h5v5'],
  ['arena', 'Arenastudio 4.0', 'Livedata, rekordlinjer och lagkapper i 3D', 'M3 8l9-5 9 5-9 5-9-5ZM3 8v9l9 5 9-5V8M12 13v9M7.5 5.5l9 5'],
  ['lab', 'Grafiklabbet', 'Prototyper för Nova, Leo och David', 'M8 3h8M10 3v7L3.8 19q-1 2 1.5 2h13.4q2.5 0 1.5-2L14 10V3M7 14q2-1 5 0t5 0'],
]
const prototypes = [
  [0, 'Poser och träningsprofiler', NovaPrototype],
  [1, 'Illustration och lagkläder', LeoPrototype],
  [4, 'Klubbmössa och spegelglas', DavidPrototype],
]
const models = presets.map(preset => ({...initial,...preset}))
const views = {half:'Halvfigur', face:'Ansikte', full:'Helfigur', team:'Alla fem'}
const names = options.avatar

function Glyph({path}) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={path}/></svg>
}

function Picker({label, ids, value, onChange}) {
  return <label className="gs-picker">
    <span>{label}</span>
    <select aria-label={label} value={value} onChange={event=>onChange(Number(event.target.value))}>
      {ids.map(id=><option key={id} value={id}>{names[id]}</option>)}
    </select>
    <Glyph path="m6 9 6 6 6-6"/>
  </label>
}

function Showcase({comparison, change, animate}) {
  const {reference,selected,view}=comparison
  const team=view==='team'
  const ids=team ? lineupOrder : [reference,selected]
  return <div className="gs-showcase" data-view={view}>
    <div className="gs-camera" role="group" aria-label="Välj utsnitt">
      {Object.entries(views).map(([id,label])=><button type="button" key={id}
        aria-pressed={id===view} onClick={()=>change({...comparison,view:id})}>{label}</button>)}
    </div>
    <div className="gs-lineup" role="img" aria-label={ids.map(id=>names[id]).join(', ')+' · '+views[view]}>
      {ids.map(id=><div key={id} className="gs-figure">
        <Illustration model={models[id]} view={view==='face'?'face':view==='half'?'stage':'team'}/>
        {team && <span>{names[id]}</span>}
      </div>)}
    </div>
    <div className="gs-controls">
      {team ? <strong>Alla grundfigurer</strong> : <>
        <Picker label="Referens" ids={references} value={reference}
          onChange={id=>change({...comparison, reference:id, selected:id===selected?reference:selected})}/>
        <Picker label="Jämför med" ids={models.map(m=>m.avatar)} value={selected}
          onChange={id=>change({...comparison,reference:matchReference(reference,id),selected:id})}/>
      </>}
      <button type="button" className="gs-play" onClick={animate}>
        <Glyph path="M6 4v16l13-8Z"/>I rörelse
      </button>
    </div>
  </div>
}

function CompareLook({close}){
  const [current,select]=useState(1)
  const [look,setLook]=useState({hair:16,hairColor:10})
  const [mood,express]=useState('idle')
  const swimmers=React.useMemo(()=>models.map(base=>({...base,...look,cap:0,goggles:0})),[look])
  const model=swimmers[current]
  function apply({hair,hairColor,hairFinish,face,eyes}){
    setLook({hair,hairColor,hairFinish,face,eyes})
  }
  return <section className="sal-lab" aria-label="Gemensam förhandsvisning">
    <div className="sal-label"><h2>Prova på alla fem</h2>
      <button type="button" className="sal-toggle" onClick={close}>Tillbaka</button>
    </div>
    <div className="sal-row" role="group" aria-label="Välj närbild">
      {lineupOrder.map(id=><button type="button" key={id} aria-pressed={current===id} onClick={()=>select(id)}>
        <Illustration model={expressiveModel(swimmers[id],mood)} view="face"/>{names[id]}</button>)}
    </div>
    <div className="sal-lab-grid">
      <Salon model={model} change={apply}/>
      <div className="sal-focus">
        <Studio visible animated mood={mood} resting={mood==='rest'}>
          <div className="sal-closeup">
            <StudioFigure model={model} view="face" animated/>
            <PortraitControls/>
          </div>
        </Studio>
        <div className="sal-moods" role="group" aria-label="Prova uttryck">
          {Object.entries({idle:'Lugn',focus:'Start',win:'PB',rest:'Vila'}).map(([id,title])=>
            <button type="button" key={id} aria-pressed={mood===id} onClick={()=>express(id)}>{title}</button>)}
        </div>
        <FaceButton model={model} change={apply} mode="coach"/>
        <small>Testa samma frisyr och ansiktsdrag på alla fem. Simmarnas profiler påverkas inte.</small>
      </div>
    </div>
  </section>
}

function Overview({open, comparison, change}) {
  const [compare,setCompare]=useState(false)
  if(compare)return <CompareLook close={()=>setCompare(false)}/>
  return <div className="gs-home">
    <div className="gs-heading">
      <h2>Grafikstudio</h2>
      <p>Leo och David är referenser för stil och rörelse. Valet av grundfigur påverkar inte tävlingstiden.</p>
      <button className="sal-toggle" type="button" onClick={()=>setCompare(true)}><Glyph path={tools[1][3]}/>Prova på alla fem</button>
    </div>
    <Showcase {...{comparison,change}} animate={()=>open('animation',comparison)}/>
    <div className="gs-tools" role="group" aria-label="Välj verktyg">
      {tools.map(([id,label,detail,path])=><button key={id} type="button" data-tool={id}
        aria-label={label} onClick={()=>open(id)}>
        <span><Glyph path={path}/></span>
        <span><strong>{label}</strong><small>{detail}</small></span>
        <Glyph path="m9 6 6 6-6 6"/>
      </button>)}
    </div>
  </div>
}

function Lab({accountId}) {
  const [active,setActive]=useState(0)
  const Prototype=prototypes[active][2]
  return <>
    <div className="gs-lab">
      <h2>Grafiklabbet</h2>
      <p>Prova de tidigare prototyperna. Ändringar stannar här och försvinner när du byter prototyp.</p>
      <div role="group" aria-label="Välj prototyp">
        {prototypes.map(([id,detail],i)=><button type="button" key={id}
          aria-pressed={i===active} onClick={()=>setActive(i)}>
          <Illustration model={models[id]} view="face"/>
          <span>{names[id]}<small>{detail}</small></span>
        </button>)}
      </div>
    </div>
    <Prototype accountId={accountId}/>
  </>
}

export default function GraphicsStudio({accountId,visible,destination,onNavigate}) {
  const {tool='home',motion}=destination
  const [visited,setVisited]=useState(false)
  const [faceVisited,setFaceVisited]=useState(false)
  const [comparison,change]=useState({reference:references[0],selected:references[1],view:'half'})
  const panel=useRef(null)
  const active=visible ? tool : null
  function open(id,preview=null) {
    if(id==='studio')setVisited(true)
    if(id==='face')setFaceVisited(true)
    onNavigate({tool:id,motion:preview})
  }
  useLayoutEffect(()=>{
    if(!visible)return
    const node=panel.current
    node.focus({preventScroll:true})
    const top=node.getBoundingClientRect().top
    if(top<0 || top>window.innerHeight*.4)node.scrollIntoView({block:'start'})
  },[tool,visible])
  return <section className="gs-root" hidden={!visible} aria-label="Grafikstudio" ref={panel} tabIndex={-1}>
    {visible && <div className="gs">
      {tool==='home' ? <Overview {...{open,comparison,change}}/> :
        <div className="gs-path">
          <button type="button" aria-label="Tillbaka till Grafikstudio" onClick={()=>open('home')}><Glyph path="M20 12H4m7-7-7 7 7 7"/>Grafikstudio</button>
          <select aria-label="Byt verktyg" value={tool} onChange={e=>open(e.target.value)}>
            {tools.map(([id,name])=><option value={id} key={id}>{name}</option>)}
          </select>
        </div>}
      {tool==='lab' && <Lab accountId={accountId}/>}
    </div>}
    {/* Keep the coach's local edits and undo stack when switching tools. */}
    {visited && <div hidden={active!=='studio'}><LegendsAvatar accountId={accountId} visible={active==='studio'}/></div>}
    {(faceVisited || active==='face') && <FaceStudio accountId={accountId} visible={active==='face'}/>}
    {active==='animation' && <AnimationStudio accountId={accountId} comparison={motion}/>}
    {active==='development' && <DevelopmentStudio accountId={accountId}/>}
    {active==='technique' && <TechniqueStudio accountId={accountId}/>}
    {active==='arena' && <ArenaStudio/>}
  </section>
}
