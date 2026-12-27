import React,{useRef,useState} from 'react'
import { strokeName } from '../shared/legends-player.js'
import { strokes } from '../shared/legends-special.js'
import { breakoutRecord,breakoutRules } from '../shared/legends-breakout.js'
import { useQuickPool,QuickAction,PracticeCost } from './legends-quick-pool.jsx'
import { quickBreakout,breakoutTip } from './legends-quick-breakout.js'
import './legends-quick-breakout.css'

const buttons={loading:'Laddar bassängen…',idle:'Starta övning →',surface:'Första armtaget…',done:'Ny uppgång ↻',
  replay:'Avsluta repris',miss:'Försök igen ↻',pause:'Börja om ↻'}
const timing=ms=>ms===0?'Mitt i!':(ms>0?'+':'−')+Math.abs(ms)+' ms'

export default function QuickBreakout({model,initialStroke,center,receipt,busy,reset,prepare,finish,classic}){
  const [stroke,setStroke]=useState(strokes.includes(initialStroke)?initialStroke:'freestyle')
  const [calm,setCalm]=useState(false),[paid,setPaid]=useState(false)
  const [stage,setStage]=useState('loading'),[result,setResult]=useState(null)
  const [offsets,setOffsets]=useState([])
  const step=offsets.length
  const rail=useRef(null)
  const rules=breakoutRules(stroke,calm)
  const {breast,targets,zone,duration}=rules
  const labels=breast?['Fjärilskick','Svaldrag','Benspark','Uppgång']:['Kick 1','Kick 2','Kick 3','Uppgång']
  const {canvas,scene,game,preparing,handlers,animate,stop}=useQuickPool({
    stroke,model,classic,setStage,reset,finish,
    async load(){
      const {breakoutScene}=await import('./legends-arena/breakout-scene.js')
      return (...args)=>{
        const pool=breakoutScene(...args)
        return pool.render(rules,0,[],0)?pool:null
      }
    },
  })
  const best=center.records[breakoutRecord(stroke,calm)]||0
  const done=stage==='done',replay=stage==='replay',playing=stage==='play'
  const locked=busy||playing||stage==='surface'||replay
  const price=paid&&center.energy>=5?5:0
  const tips={
    idle:'Tryck när den vita linjen når varje ring. Sista trycket startar simningen.',
    play:breast?'En fjärilskick, ett långt drag och en bröstbenspark.':'Håll rytmen i tre kickar. Gå upp vid guldringen.',
    surface:'Följ farten in i första armtaget.',
    replay:'Dina fyra tryck i slowmotion. Minus är tidigt och plus är sent.',
    miss:'Du missade '+labels[step]?.toLowerCase()+'. Prova lugnare tempo. Ingen energi drogs.',
    pause:'Försöket avbröts. Ingen energi drogs.',
    done:done&&breakoutTip(rules,result),
  }

  async function press(){
    if(preparing.current||!scene.current)return
    if(replay){game.current.pause();return}
    if(playing){game.current.press(performance.now());return}
    if(locked)return
    if(canvas.current.getBoundingClientRect().top<0)canvas.current.scrollIntoView({block:'start',behavior:'instant'})
    preparing.current=true
    const data=await prepare({stroke,calm},price)
    preparing.current=false
    if(!data?.roundId)return
    if(!scene.current){handlers.current.reset();return}
    const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let last=0,count=-1
    game.current=quickBreakout({rules,
      change(next,outcome){
        if(next==='miss'||next==='pause')handlers.current.reset()
        setResult(outcome??null)
        setStage(next)
      },
      draw(ms,moves,slow){
        const index=moves.length
        const meter=rail.current
        if(count!==index){
          count=index
          setOffsets(moves.map((t,i)=>t-targets[i]))
        }
        // Keep the labels evenly spaced while the longer pull gets more time.
        const end=targets.findIndex(t=>t>ms)
        const i=end<0?4:end
        const from=targets[i-1]??0,to=targets[i]??duration
        const part=(ms-from)/(to-from)
        const pos=i===0?part*.125:i===4?.875+part*.125:(i-.5+part)/4
        meter.style.setProperty('--pos',pos*100+'%')
        meter.dataset.cue=Math.abs(targets[index]-ms)<=zone?index:''
        if(reduced&&!slow&&ms>0&&ms<duration)return
        const now=performance.now()
        scene.current?.render(rules,ms,moves,last?now-last:0)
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
    setOffsets([])
    rail.current.style.removeProperty('--pos')
    delete rail.current.dataset.cue
    setStage('idle')
    reset()
    scene.current?.render(rules,0,[],0)
  }
  return <section className="sl-relay sl-sprint qb" aria-label="Uppgången 3D">
    <div className="sl-relay-top">
      <div><small>UNDER VATTNET · 3D</small><h2>Uppgången</h2></div>
      <div><small>{done||replay?'Poäng':'Maxpoäng'}</small><strong>{done||replay?(receipt?.score??result.score):400}</strong></div>
    </div>
    <div className="sl-race-event">
      <label>Simsätt<select aria-label="Simsätt" value={stroke} disabled={locked}
        onChange={e=>{clear();setStage('loading');setStroke(e.target.value)}}>
        {strokes.map(id=><option key={id} value={id}>{strokeName(id)}</option>)}
      </select></label>
      <b>4 tryck · {Math.round(duration/1000)} s</b>
    </div>
    <div className="qs" data-stage={stage}>
      <div className="qs-stage">
        <canvas ref={canvas} aria-label={'Undervattensarbete och uppgång i '+strokeName(stroke)}
          onPointerDown={e=>{if(playing&&e.isPrimary&&e.button===0)press()}}/>
        {stage==='loading'&&<div className="qs-load">Gör i ordning bana 4…</div>}
        {done&&<button type="button" className="qs-replay" onClick={()=>{game.current.replay(performance.now());animate()}}>▷ Se igen</button>}
        <div className="qs-caption"><span>{replay?'Slowmotion':done?'Första armtaget':breast?'Svaldrag':'Delfinkickar'}</span>
          {(playing||replay||stage==='surface')&&<b>{step===4?'Första armtaget':labels[step]+' · '+(step+1)+' / 4'}</b>}
          {done&&<b>{result.hits} / 4 i takt</b>}
        </div>
      </div>
      <div className="qs-console">
        <div className="qb-rail" ref={rail} aria-label="Rytm">
          {labels.map((label,i)=><div key={i} data-hit={i<step?Math.abs(offsets[i])<=zone:undefined}>
            <i>{i+1}</i><span>{label}</span><b>{i<step&&timing(offsets[i])}</b>
          </div>)}
        </div>
        <div role="status">{done&&receipt?.record&&<b>Nytt rekord! </b>}{tips[stage]}</div>
      </div>
      <QuickAction press={press} loading={stage==='loading'} waiting={stage==='surface'||busy&&!replay}>
        {busy&&!replay?(done?'Sparar…':'Förbereder…'):playing?labels[step]:buttons[stage]}
      </QuickAction>
      {done&&receipt?.energy>0&&<div className="qb-reward">+{receipt.energy+receipt.bonus} Gainz i Övergång · +3 XP</div>}
      <div className="sl-race-foot">
        <span>Bäst här · {best} / 400</span>
        <label><input type="checkbox" checked={calm} disabled={locked} onChange={e=>{clear();setCalm(e.target.checked)}}/>Lugnare tempo</label>
      </div>
      <PracticeCost price={price} energy={center.energy} locked={locked} setPaid={setPaid}/>
      <details className="qs-help"><summary>Så hittar du rytmen</summary>
        <p>{breast?'Börja med en fjärilskick. Dra händerna hela vägen till låren i svaldraget. Sträck fram armarna och tryck till med en bröstbenspark.':
          'Sträck ut i pil '+(stroke==='backstroke'?'på rygg':'på mage')+'. Börja varje kick med en våg genom kroppen. Håll samma takt i alla tre kickarna.'}
          {' '}Vid guldringen går du från undervattensarbete till första armtaget.</p>
        <p>Tryck på knappen, i bassängen eller med mellanslag. Varje ring ger upp till 100 poäng.
          Minus betyder tidigt och plus betyder sent. Rekord sparas per simsätt och tempo.</p>
        <p>Rytmen är anpassad för spelet. Du kan se om försöket hur många gånger du vill utan att använda energi.</p>
      </details>
    </div>
  </section>
}
