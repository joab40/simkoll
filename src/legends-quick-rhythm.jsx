import React,{useRef,useState} from 'react'
import { strokeName } from '../shared/legends-player.js'
import { strokes } from '../shared/legends-special.js'
import { rhythmRecord,breakoutRules,finishRules,finishLoss } from '../shared/legends-rhythm.js'
import { progressUnderwaterLevel } from '../shared/legends-underwater.js'
import { drillFlow } from './legends-arena/breakout.js'
import { useQuickPool,QuickAction,PracticeCost } from './legends-quick-pool.jsx'
import { quickRhythm,breakoutTip,finishTip } from './legends-quick-rhythm.js'
import './legends-quick-rhythm.css'

const buttons={loading:'Laddar bassängen…',idle:'Starta övning →',surface:'Första armtaget…',done:'Ny uppgång ↻',
  replay:'Avsluta repris',miss:'Försök igen ↻',pause:'Börja om ↻'}
const timing=ms=>ms===0?'Mitt i!':(ms>0?'+':'−')+Math.abs(ms)+' ms'

const seconds=cs=>(cs/100).toFixed(2).replace('.',',')+' s'

export default function QuickRhythm({kind,model,initialStroke,center,receipt,busy,reset,prepare,finish,classic,progress}){
  const [stroke,setStroke]=useState(strokes.includes(initialStroke)?initialStroke:'freestyle')
  const [calm,setCalm]=useState(false),[paid,setPaid]=useState(false)
  const [stage,setStage]=useState('loading'),[result,setResult]=useState(null)
  const [offsets,setOffsets]=useState([])
  const step=offsets.length
  const rail=useRef(null)
  const clock=useRef(null)
  const isFinish=kind==='finish'
  const level=isFinish?undefined:progressUnderwaterLevel(progress,stroke)
  const [take,setTake]=useState(null)
  const title=isFinish?'Målgången':'Uppgången'
  const rules=isFinish?finishRules(stroke,calm):breakoutRules(stroke,calm)
  const {breast,targets,zone,duration}=rules
  const labels=isFinish?['Sista armtaget','Sträck ut']:breast?['Fjärilskick','Svaldrag','Benspark','Uppgång']:['Kick 1','Kick 2','Kick 3','Uppgång']
  const {canvas,scene,game,preparing,handlers,animate,stop}=useQuickPool({
    stroke,model,classic,setStage,reset,finish,
    async load(){
      const create=isFinish?(await import('./legends-arena/finish-scene.js')).finishScene:
        (await import('./legends-arena/breakout-scene.js')).breakoutScene
      return (...args)=>{
        const pool=create(...args)
        return pool.render(rules,0,[],0,level)?pool:null
      }
    },
  })
  const best=center.records[rhythmRecord(kind,stroke,calm)]||0
  const done=stage==='done',replay=stage==='replay',playing=stage==='play'
  const flow=!isFinish&&take&&done&&drillFlow(rules,targets.map((v,i)=>v+result.offsets[i]),take.level,take.settings)
  const locked=busy||playing||stage==='surface'||replay
  const price=paid&&center.energy>=5?5:0
  const split=score=>seconds(rules.split+finishLoss(score))
  const contact=rules.both?'Båda händerna':stroke==='backstroke'?'På rygg · en hand':'En hand'
  const tips={
    idle:isFinish?'Tryck vid första ringen för sista taget. Sträck ut vid guldringen.':'Tryck när den vita linjen når varje ring. Sista trycket startar simningen.',
    play:isFinish?(!step?'Tajma sista armtaget vid den första ringen.':rules.both?'Sträck båda händerna samtidigt mot plattan.':'Fortsätt kicka medan du sträcker ut mot plattan.'):breast?'En fjärilskick, ett långt drag och en bröstbenspark.':'Håll rytmen i tre kickar. Gå upp vid guldringen.',
    surface:isFinish?'Hela vägen in!':'Följ farten in i första armtaget.',
    replay:'Dina tryck i slowmotion. Minus är tidigt och plus är sent.',
    miss:'Du missade ring '+(step+1)+'. Prova lugnare tempo. Ingen energi drogs.',
    pause:'Försöket avbröts. Ingen energi drogs.',
    done:done&&(isFinish?finishTip:breakoutTip)(rules,result),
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
    // Keep the replay on this attempt's level even after the award arrives.
    const settings=handlers.current.technique
    if(!isFinish)setTake({level,settings})
    const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let last=0,count=-1
    game.current=quickRhythm({rules,
      change(next,outcome){
        if(next==='miss'||next==='pause')handlers.current.reset()
        setResult(outcome??null)
        setStage(next)
      },
      draw(ms,moves,slow,endTime){
        if(clock.current)clock.current.textContent=seconds(Math.floor(ms/(10*rules.scale)))
        const index=moves.length
        const meter=rail.current
        if(count!==index){
          count=index
          setOffsets(moves.map((t,i)=>t-targets[i]))
        }
        // Keep the labels evenly spaced while the longer pull gets more time.
        const end=targets.findIndex(t=>t>ms)
        const i=end<0?targets.length:end
        const from=targets[i-1]??0,to=targets[i]??endTime
        const part=(ms-from)/(to-from)
        const pos=(i===0?part/2:i===targets.length?i-.5+part/2:i-.5+part)/targets.length
        meter.style.setProperty('--pos',pos*100+'%')
        meter.dataset.cue=Math.abs(targets[index]-ms)<=zone?index:''
        if(reduced&&!slow&&ms>0&&ms<endTime)return
        const now=performance.now()
        scene.current?.render(rules,ms,moves,last?now-last:0,level,settings)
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
    setTake(null)
    setOffsets([])
    if(clock.current)clock.current.textContent=seconds(0)
    rail.current.style.removeProperty('--pos')
    delete rail.current.dataset.cue
    setStage('idle')
    reset()
    scene.current?.render(rules,0,[],0,level,handlers.current.technique)
  }
  return <section className="sl-relay sl-sprint qb" data-drill={kind} aria-label={title+' 3D'}>
    <div className="sl-relay-top">
      <div><small>{isFinish?'SISTA 5 M':'UNDER VATTNET'} · 3D</small><h2>{title}</h2></div>
      {isFinish?<div><small>Perfekt tajming</small><strong>{seconds(rules.split)}</strong></div>:
        <div><small>{done||replay?'Poäng':'Maxpoäng'}</small><strong>{done||replay?(receipt?.score??result.score):400}</strong></div>}
    </div>
    <div className="sl-race-event">
      <label>Simsätt<select aria-label="Simsätt" value={stroke} disabled={locked}
        onChange={e=>{clear();setStage('loading');setStroke(e.target.value)}}>
        {strokes.map(id=><option key={id} value={id}>{strokeName(id)}</option>)}
      </select></label>
      <b>{!isFinish&&<>Nivå {take?.level??level} · </>}{targets.length} tryck · {Math.round(duration/1000)} s</b>
    </div>
    <div className="qs" data-stage={stage}>
      <div className="qs-stage">
        <canvas ref={canvas} aria-label={title+' i '+strokeName(stroke)}
          onPointerDown={e=>{if(playing&&e.isPrimary&&e.button===0)press()}}/>
        {isFinish&&<span className="qb-clock" ref={clock}>{seconds(0)}</span>}
        {flow&&<span className="qb-clock">{flow.kept} % fart kvar</span>}
        {stage==='loading'&&<div className="qs-load">Gör i ordning bana 4…</div>}
        {done&&<button type="button" className="qs-replay" onClick={()=>{game.current.replay(performance.now());animate()}}>▷ Se igen</button>}
        <div className="qs-caption"><span>{replay?'Slowmotion':isFinish?contact:done?'Första armtaget':breast?'Svaldrag':'Delfinkickar'}</span>
          {(playing||replay||stage==='surface')&&<b>{step===targets.length?(isFinish?'Mot plattan':'Första armtaget'):labels[step]+' · '+(step+1)+' / '+targets.length}</b>}
          {done&&<b>{isFinish?(finishLoss(result.score)?seconds(finishLoss(result.score))+' att hämta':'Full fart i mål!'):result.hits+' / 4 i takt'}</b>}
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
        {busy&&!replay?(done?'Sparar…':'Förbereder…'):playing?labels[step]:isFinish&&done?'Ny målgång ↻':isFinish&&stage==='surface'?'Mot plattan…':buttons[stage]}
      </QuickAction>
      {flow&&<div className="qb-speed" role="status">
        <span>{breast?'Bröstbenspark':'Sista kicken'} <b>{flow.kickSpeed.toFixed(2).replace('.',',')} m/s</b></span>
        <span>Första taget <b>{flow.firstSpeed.toFixed(2).replace('.',',')} m/s</b></span>
        <span>{result.offsets[3]===0?'I takt':result.offsets[3]<0?'Tidigt':'Sent'} <b>{timing(result.offsets[3])}</b></span>
      </div>}
      {done&&receipt?.energy>0&&<div className="qb-reward">+{receipt.energy+receipt.bonus} Gainz i {isFinish?'Fart':'Övergång'} · +3 XP</div>}
      {flow&&level>take.level&&<div className="qb-reward">Ny undervattensnivå i {strokeName(stroke).toLowerCase()} · {level} / 100</div>}
      <div className="sl-race-foot">
        <span>Bäst här · {isFinish?(best?split(best):'–'):best+' / 400'}</span>
        <label><input type="checkbox" checked={calm} disabled={locked} onChange={e=>{clear();setCalm(e.target.checked)}}/>Lugnare tempo</label>
      </div>
      <PracticeCost price={price} energy={center.energy} locked={locked} setPaid={setPaid}/>
      {isFinish?<details className="qs-help"><summary>Så tar du med farten in i mål</summary>
        <p>Tryck på knappen, i bassängen eller med mellanslag. Tajma först det sista armtaget.
          Om du börjar för tidigt glider du sista biten. Väntar du för länge hinner du inte dra klart.</p>
        <p>{rules.both?'Sträck fram båda händerna samtidigt mot plattan.':stroke==='backstroke'?
          'Ligg kvar på rygg och sträck en hand mot plattan. Håll i kicken.':'Fortsätt kicka och sträck fram en hand utan att lyfta huvudet.'}</p>
        <p>Minus betyder tidigt och plus betyder sent. Femman är en simulerad övningstid.
          Ditt bästa resultat sparas per simsätt och tempo. Repriser kostar ingen energi.</p>
      </details>:<details className="qs-help"><summary>Så hittar du rytmen</summary>
        <p>{breast?'Börja med en fjärilskick. Dra händerna hela vägen till låren i svaldraget. Sträck fram armarna och tryck till med en bröstbenspark.':
          'Sträck ut i pil '+(stroke==='backstroke'?'på rygg':'på mage')+'. Börja varje kick med en våg genom kroppen. Håll samma takt i alla tre kickarna.'}
          {' '}Vid guldringen går du från undervattensarbete till första armtaget.</p>
        <p>Tryck på knappen, i bassängen eller med mellanslag. Varje ring ger upp till 100 poäng.
          Minus betyder tidigt och plus betyder sent. Rekord sparas per simsätt och tempo.</p>
        <p>Rytmen är anpassad för spelet. Du kan se om försöket hur många gånger du vill utan att använda energi.</p>
        <p>Fart kvar jämför den simulerade farten efter sista bensparken med farten in i första armtaget.
          Med energi tränar du undervattensarbetet i valt simsätt. Jämför nivåerna i Min utveckling → Min uppgång.</p>
      </details>}
    </div>
  </section>
}
