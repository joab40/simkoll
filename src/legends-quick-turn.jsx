import React,{useEffect,useRef,useState} from 'react'
import { strokeName } from '../shared/legends-player.js'
import { strokes } from '../shared/legends-special.js'
import { exitTarget,turnAngle,turnRecord,turnRules } from '../shared/legends-turn.js'
import { usePublished } from './legends-studio-context.js'
import { angleLabel,quickTurn,tapLabel,turnPoses } from './legends-quick-turn.js'
import './legends-relay.css'
import './legends-quick-start.css'
import './legends-quick-turn.css'

const active=['approach','push','angle']
const buttons={loading:'Laddar bassängen…',idle:'Starta övning →',push:'Skjut ifrån!',angle:'Lås vinkeln',
  exit:'Glider…',done:'Ny vändning ↻',replay:'Avsluta repris',miss:'Försök igen ↻',pause:'Börja om ↻'}

export default function QuickTurn({model,initialStroke,base,tier,center,receipt,busy,reset,prepare,finish,classic,children}){
  const [stroke,setStroke]=useState(strokes.includes(initialStroke)?initialStroke:'freestyle')
  const [calm,setCalm]=useState(false),[paid,setPaid]=useState(false)
  const [stage,setStage]=useState('loading'),[result,setResult]=useState(null)
  const rules=turnRules(base,stroke,calm)
  const {steps,flip}=rules
  const canvas=useRef(null),guide=useRef(null),meter=useRef(null),reading=useRef(null)
  const replayCue=useRef(null)
  const scene=useRef(null),game=useRef(null),frame=useRef(0),preparing=useRef(false)
  const technique=usePublished('technique')?.value?.[stroke]
  const handlers=useRef(null)
  handlers.current={model,technique,reset,finish,classic}
  const done=stage==='done',replay=stage==='replay'
  const index=active.indexOf(stage),playing=index>=0
  const locked=busy||playing||stage==='exit'||replay
  const {target,window:zone}=steps[Math.max(0,index)]
  const title=flip?'Voltvändning':'Tvåhandsvändning'
  const labels=[flip?'Volt':'Tillslag','Frånskjut','Vinkel']
  const poses=turnPoses(flip)
  const best=center.records[turnRecord(stroke,tier,calm)]
  const price=paid&&center.energy>=5?5:0
  const tips={
    approach:flip?'Börja volten i grönt, innan du når väggen.':'Sätt båda händerna i väggen samtidigt i grönt.',
    push:'Tryck i grönt när fötterna har stöd mot väggen.',
    angle:'Sträck ut i pil. Sikta på '+angleLabel(exitTarget)+'.',
    exit:'Följ händerna ut från väggen.',
    miss:'Tiden gick ut. Prova lugnare tempo. Ingen energi drogs.',
    pause:'Pausat. Ingen energi drogs.',
    replay:'Följ rotationen, fötterna mot väggen och glidet.',
    done:result?.tip,
  }

  useEffect(()=>{
    let closed=false
    const fail=()=>{
      if(closed)return
      cancelAnimationFrame(frame.current)
      game.current=null
      scene.current=null
      handlers.current.classic(true)
    }
    import('./legends-arena/turn-scene.js').then(({turnScene})=>{
      if(closed)return
      const {model,technique}=handlers.current
      scene.current=turnScene(canvas.current,model,stroke,technique,guide.current,fail)
      if(scene.current)setStage('idle')
    }).catch(fail)
    const hide=()=>{if(document.hidden)game.current?.pause(performance.now())}
    document.addEventListener('visibilitychange',hide)
    return ()=>{
      closed=true
      document.removeEventListener('visibilitychange',hide)
      cancelAnimationFrame(frame.current)
      game.current=null
      scene.current?.dispose()
      scene.current=null
    }
  },[stroke])

  function animate(){
    cancelAnimationFrame(frame.current)
    const tick=()=>{
      if(game.current?.frame(performance.now()))frame.current=requestAnimationFrame(tick)
    }
    frame.current=requestAnimationFrame(tick)
  }
  async function press(){
    if(preparing.current||!scene.current)return
    if(replay){game.current.pause(performance.now());return}
    if(playing){game.current.press(performance.now());return}
    if(locked)return
    preparing.current=true
    const data=await prepare({stroke,calm},price)
    preparing.current=false
    if(!data?.roundId)return
    if(!scene.current){handlers.current.reset();return}
    const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let last=0,replaying=false
    game.current=quickTurn({rules,
      change(next,outcome){
        replaying=next==='replay'
        if(next==='miss'||next==='pause')handlers.current.reset()
        setResult(outcome??null)
        setStage(next)
      },
      draw(time,f,outcome,freeze,step){
        if(f!=null){
          meter.current.style.setProperty('--pos',f*100+'%')
          const hit=Math.abs(f-steps[step].target)<=steps[step].window
          meter.current.dataset.hit=hit
          if(step===2){
            const angle=turnAngle(f)
            reading.current.textContent=angleLabel(angle)
            guide.current.style.setProperty('--angle',-angle+'deg')
            guide.current.dataset.clean=hit
          }else reading.current.textContent=hit?'Nu!':f<steps[step].target?'Vänta':'Sent'
        }
        if(replaying&&outcome){
          const focus=time<poses[1]+.17?0:time<poses[2]+.16?1:2
          replayCue.current.textContent=labels[focus]+' · '+(focus===2?angleLabel(outcome.angle):tapLabel(outcome.times[focus]))
          replayCue.current.dataset.hit=outcome.clean[focus]
        }
        if(reduced&&!freeze&&f!==0&&!replaying)return
        const now=performance.now()
        scene.current?.render(time,outcome,last?now-last:0)
        last=now
      },
      finish:moves=>{
        if(!scene.current)return
        setPaid(false)
        handlers.current.finish(moves)
      },
    })
    game.current.begin(performance.now())
    if(document.hidden)game.current.pause(performance.now())
    else animate()
  }
  function clear(){
    cancelAnimationFrame(frame.current)
    game.current=null
    setResult(null)
    reset()
  }
  return <section className="sl-relay sl-sprint qt" aria-label="Vändningsjakten">
    <div className="sl-relay-top">
      <div><small>SIMHALLEN · 3D</small><h2>Vändningsjakten</h2></div>
      <div><small>{done||replay?'Poäng':'Maxpoäng'}</small><strong>{done||replay?(receipt?.score??'…'):300}</strong></div>
    </div>
    <div className="sl-race-event">
      <label>Simsätt<select aria-label="Simsätt" value={stroke} disabled={locked}
        onChange={e=>{clear();setStage('loading');setStroke(e.target.value)}}>
        {strokes.map(id=><option key={id} value={id}>{strokeName(id)}</option>)}
      </select></label>
      <div className="qs-switch" role="group" aria-label="Vändningsläge">
        <button type="button" aria-pressed="true" disabled={locked}>3D-vändning</button>
        <button type="button" aria-pressed="false" disabled={locked} onClick={()=>classic(false)}>Klassisk</button>
      </div>
    </div>
    <div className="qs" data-stage={stage}>
      <div className="qs-stage">
        <canvas ref={canvas} aria-label={title+' under vatten'}
          onPointerDown={e=>{if(playing&&e.isPrimary&&e.button===0)press()}}/>
        {stage==='loading'&&<div className="qs-load">Gör i ordning bana 4…</div>}
        {done&&<button type="button" className="qs-replay" onClick={()=>{game.current.replay(performance.now());animate()}}>▷ Se igen</button>}
        <div className="qs-angle" hidden={!done&&index!==2} ref={guide} data-clean={result?.clean[2]}
          style={{'--angle':-(result?.angle??0)+'deg','--goal':-exitTarget+'deg'}} aria-hidden="true">
          <i/><i/><i/>{done&&<b>{angleLabel(result.angle)}</b>}
        </div>
        <div className="qs-caption"><span>{replay?'Slowmotion':done?'Glid':title}</span>
          <b>{playing?(index+1)+' / 3 · '+labels[index]:done?result.clean.filter(Boolean).length+' / 3 i grönt':''}</b>
          <b hidden={!replay} ref={replayCue}/>
        </div>
      </div>
      <div className="qs-console">
        <div className="qs-meter" ref={meter} hidden={!playing}
          style={{'--target':target*100+'%','--zone':zone*100+'%'}}>
          <div><span>{index===2?'Flackt':'Tidigt'}</span><strong ref={reading}/><span>{index===2?'Djupt':'Sent'}</span></div>
          <div><i/><b/></div>
        </div>
        {!playing&&(result?<div className="qs-stats">{labels.map((label,i)=>
          <span key={i}>{label}<b data-hit={result.clean[i]}>{i===2?angleLabel(result.angle):tapLabel(result.times[i])}</b></span>)}</div>:
          <div className="qs-steps">{labels.map((label,i)=><span key={i} data-active={!i}><i>{i+1}</i>{label}</span>)}</div>)}
        <div role="status">{done&&receipt?.record&&<b>Nytt rekord! </b>}{tips[stage]||'Tryck tre gånger i grönt. Samma knapp hela vägen.'}</div>
      </div>
      <button className="sl-race-button" type="button" disabled={stage==='loading'}
        aria-disabled={stage==='exit'||busy&&!replay} onContextMenu={e=>e.preventDefault()}
        onPointerDown={e=>{if(e.isPrimary&&e.button===0)press()}}
        onKeyDown={e=>{if(['Space','Enter'].includes(e.code)){e.preventDefault();if(!e.repeat)press()}}}
        onClick={e=>{if(!e.detail)press()}}>
        {busy&&!replay?(done?'Sparar…':'Förbereder…'):stage==='approach'?(flip?'Vänd!':'Sätt i händerna!'):buttons[stage]}
      </button>
      {done&&receipt&&<div className="qt-reward">
        {receipt.energy>0&&<b>+{receipt.energy+receipt.bonus} Gainz · +3 XP</b>}
        {receipt.saves>0&&<span> Badmössan räddade {receipt.saves} tryck.</span>}
      </div>}
      <div className="sl-race-foot">
        <span>Bäst här · {best||0} / 300</span>
        <label><input type="checkbox" checked={calm} disabled={locked} onChange={e=>{
          clear();setCalm(e.target.checked);setStage('idle');scene.current?.render(poses[0],null,0)
        }}/>Lugnare tempo</label>
      </div>
      <label className="qt-price"><input type="checkbox" disabled={locked||center.energy<5} checked={!!price}
        onChange={e=>setPaid(e.target.checked)}/>
        <span>Träna för 5 energi · Saldo {center.energy}<small>{price?'Ger 5 Gainz och 3 XP.':'Öva fritt utan att använda energi.'}</small></span>
      </label>
      <details className="qs-help"><summary>Så läser du vändningen</summary>
        <p>{flip?'Tryck precis när du ska börja volten.':'Tryck när båda händerna når väggen.'} Nästa tryck tajmar frånskjutet när fötterna tar stöd.
          Tiderna visar hur tidigt eller sent du tryckte i övningen.</p>
        <p>Sista trycket styr glidet. Spelets mål är {angleLabel(exitTarget)} från vågrätt. Den streckade linjen visar målet.
          Varje moment ger upp till 100 poäng. Repriser påverkar varken poäng eller energi.</p>
      </details>
    </div>
    {children}
  </section>
}
