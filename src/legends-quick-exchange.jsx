import React,{useRef,useState} from 'react'
import { strokeName } from '../shared/legends-player.js'
import { cleanExchange,driveMs,exchangeRecord,exchangeRules,nextStroke } from '../shared/legends-exchange.js'
import { useQuickPool,QuickAction,PracticeCost } from './legends-quick-pool.jsx'
import { quickExchange,exchangeTip,gapText } from './legends-quick-exchange.js'
import './legends-quick-exchange.css'

const clock=ms=>(ms/1000).toFixed(3).replace('.',',')+' s'
const buttons={loading:'Laddar bassängen…',idle:'Starta växling →',approach:'Tryck ifrån!',flight:'I luften…',
  done:'Ny växling ↻',early:'Försök igen ↻',miss:'Försök igen ↻',pause:'Börja om ↻',replay:'Avsluta repris'}
// Expand the final part of the approach so the aiming zone stays legible on a phone.
const msPerPercent=16
const position=gap=>Math.min(100,gap< -600?12.5*(-600/gap)**3:50+gap/msPerPercent)+'%'

export default function QuickExchange({model,center,receipt,busy,reset,prepare,finish,classic}){
  const [stroke,setStroke]=useState('freestyle')
  const [calm,setCalm]=useState(false),[guide,setGuide]=useState(true),[paid,setPaid]=useState(false)
  const [stage,setStage]=useState('loading'),[result,setResult]=useState(null)
  const meter=useRef(null),events=useRef(null),markers=useRef(null)
  const options={stroke,calm,guide}
  const best=center.records[exchangeRecord(options)]
  const {canvas,scene,game,preparing,handlers,animate,stop}=useQuickPool({
    stroke,model,classic,setStage,reset,finish,
    async load(){
      const {exchangeScene}=await import('./legends-arena/exchange-scene.js')
      return (...args)=>{
        const pool=exchangeScene(...args,markers.current)
        return pool.render(exchangeRules('preview',options),0,undefined,0)?pool:null
      }
    },
  })
  const playing=stage==='approach',replay=stage==='replay',done=stage==='done'
  const locked=busy||playing||stage==='flight'||replay||stage==='loading'
  const price=paid&&center.energy>=5?5:0
  const tips={
    idle:'Starta frånskjutet strax innan kompisen når väggen. Fötterna lyfter '+driveMs+' ms senare.',
    approach:guide?'Tryck när den vita linjen når grönt.':'Följ sista armtaget och börja frånskjutet före islaget.',
    flight:'Frånskjutet är igång. Följ handen och fötterna.',
    replay:'Slowmotion · Jämför när handen slår i och när fötterna lyfter.',
    early:'Alldeles för tidigt. Vänta in sista armtaget. Ingen energi drogs.',
    miss:'Kompisen är redan i mål. Tryck tidigare nästa gång. Ingen energi drogs.',
    pause:'Försöket avbröts. Ingen energi drogs.',
    done:done&&exchangeTip(result),
  }
  async function press(){
    if(preparing.current||!scene.current)return
    if(replay){game.current.pause();return}
    if(playing){game.current.press(performance.now());return}
    if(locked)return
    if(canvas.current.getBoundingClientRect().top<0)canvas.current.scrollIntoView({block:'start',behavior:'instant'})
    preparing.current=true
    const data=await prepare(options,price)
    preparing.current=false
    if(!data?.roundId)return
    if(!scene.current){handlers.current.reset();return}
    const rules=exchangeRules(data.roundId,options)
    const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let last=0
    game.current=quickExchange({rules,
      change(next,outcome){
        if(['miss','early','pause'].includes(next)||next==='done'&&outcome.gap<0)handlers.current.reset()
        setResult(outcome?{...outcome,touch:rules.touch}:null)
        setStage(next)
      },
      draw(ms,tap,slow,frozen){
        const hand=ms>=rules.touch,feet=tap!=null&&ms>=tap+driveMs
        markers.current.hidden=!frozen&&!(slow&&ms===rules.touch)
        events.current.dataset.hand=hand
        events.current.dataset.feet=feet
        meter.current.style.setProperty('--pos',position((tap??ms)+driveMs-rules.touch))
        // Guided practice can use just the meter and stills. With no
        // guide the swimmer's approach is the only cue.
        if(reduced&&guide&&!slow&&ms>0&&!frozen)return
        const now=performance.now()
        scene.current?.render(rules,ms,tap,last?now-last:0)
        last=now
      },
      finish(moves){
        if(!scene.current)return
        setPaid(false)
        handlers.current.finish(moves)
      },
    })
    game.current.begin(performance.now())
    if(document.hidden)game.current.pause()
    else animate()
  }

  function clear(){
    stop()
    setResult(null)
    setStage('idle')
    reset()
    markers.current.hidden=true
    delete events.current.dataset.hand
    delete events.current.dataset.feet
    meter.current.style.removeProperty('--pos')
    scene.current?.render(exchangeRules('preview',options),0,undefined,0)
  }
  const negative=result?.gap<0
  return <section className="sl-relay sl-sprint qe" aria-label="Växlingsjakten 3D">
    <div className="sl-relay-top">
      <div><small>LAGKAPP · 3D</small><h2>Växlingsjakten</h2></div>
      <div><small>{done?'Växlingstid':'Sikta på'}</small>
        <strong data-tone={done?(negative?'early':result.clean?'clean':'late'):undefined}>
          {done?gapText(result.gap):'0–'+cleanExchange+' ms'}</strong></div>
    </div>
    <div className="sl-race-event">
      <label>Växling<select aria-label="Växling" value={stroke} disabled={locked}
        onChange={e=>{clear();setStage('loading');setStroke(e.target.value)}}>
        {Object.entries(nextStroke).map(([from,to])=><option key={from} value={from}>{strokeName(from)} → {strokeName(to)}</option>)}
      </select></label>
      <b>1 tryck · {calm?6:4} s</b>
    </div>
    <div className="qs" data-stage={stage}>
      <div className="qs-stage">
        <canvas ref={canvas} aria-label="Din simmare på pall 4 och en simulerad lagkompis på väg in"
          onPointerDown={e=>{if(playing&&e.isPrimary&&e.button===0)press()}}/>
        <div className="qe-markers" aria-hidden="true" ref={markers} hidden><i/><i/></div>
        {stage==='loading'&&<div className="qs-load">Gör i ordning bana 4…</div>}
        {done&&<button type="button" className="qs-replay" onClick={()=>{game.current.replay(performance.now());animate()}}>▷ Se igen</button>}
        <div className="qs-caption"><span>{replay?'Slowmotion':done?'Vid islaget':'Du · Pall 4'}</span>
          <b>{done?(negative?'Tjuvväxling':result.clean?'Perfekt tajming':'Godkänd växling'):'Kompis · '+strokeName(stroke)}</b></div>
      </div>
      <div className="qs-console">
        <div className="qe-events" ref={events}>
          <div>Handen i väggen <strong>{done||replay?clock(result.touch):'Islag'}</strong></div>
          <div>Sista foten lyfter <strong>{done||replay?clock(result.release):'Lyft'}</strong></div>
        </div>
        {!guide&&!done&&!replay&&<div className="qe-blind">Utan hjälp · Du simmar {strokeName(nextStroke[stroke]).toLowerCase()}</div>}
        <div className="qe-guide" ref={meter} hidden={!guide&&!done&&!replay} aria-hidden="true">
          <div><span>För tidigt</span><strong>{done||replay?'Växling':'Tryck här'}</strong><span>Sent</span></div>
          <div><i style={{width:cleanExchange/msPerPercent+'%'}}/><b/></div>
        </div>
        <div role="status">{done&&receipt?.record&&<b>Nytt rekord! </b>}{tips[stage]}{done&&negative&&!!price&&' Ingen energi drogs.'}</div>
      </div>
      <QuickAction press={press} loading={stage==='loading'} waiting={stage==='flight'||busy&&!replay}>
        {busy&&!replay?(done?'Sparar…':'Förbereder…'):buttons[stage]}
      </QuickAction>
      {done&&receipt?.energy>0&&<div className="qt-reward">+{receipt.energy+receipt.bonus} Gainz i startteknik · +3 XP</div>}
      <div className="sl-race-foot">
        <span>Bäst här · {best?gapText(1000-best):'–'}</span>
        <label><input type="checkbox" checked={guide} disabled={locked} onChange={e=>{clear();setGuide(e.target.checked)}}/>Tajmingshjälp</label>
        <label><input type="checkbox" checked={calm} disabled={locked} onChange={e=>{clear();setCalm(e.target.checked)}}/>Lugnare tempo</label>
      </div>
      <PracticeCost price={price} energy={center.energy} locked={locked} setPaid={setPaid}/>
      <details className="qs-help"><summary>Så tajmar du växlingen</summary>
        <p>En simulerad lagkompis kommer in med olika fart. Följ sista armtaget och tryck på knappen, i bassängen eller med mellanslag för att börja skjuta ifrån.</p>
        <p>I spelet lyfter fötterna {driveMs} ms efter ditt tryck. Plus betyder att handen hann först.
          Minus är en tjuvväxling och kostar ingen energi. Försök komma så nära noll som möjligt.</p>
        <p>Rekord sparas separat för varje växling, tempo och hjälpläge. I lugnt tempo visas samma simulerade tider. Repriser kostar ingen energi.</p>
      </details>
    </div>
  </section>
}
