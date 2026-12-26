import React,{useEffect,useLayoutEffect,useRef,useState} from 'react'
import { useNewEnergyDay } from './legends-energy-day.js'
import CoachPlan from './legends-coach-plan.jsx'
import SpeedPanel from './legends-speed-panel.jsx'
import { favoriteStrokes,playerCategory,strokeName } from '../shared/legends-player.js'
import { distances,kmTime,trainingTime } from '../shared/legends-km-engine.js'
import { parseRecordTime } from '../shared/legends-record-book.js'
import { recordsFor,trialKey } from '../shared/legends-trials.js'
import { favoriteRate,savedSeconds,specialRules,specialtyPercent,strokeBonus,parts,strokes,skillCurve,strokeLevel,totalStroke,weakest,specialties,targetFor,classLabel } from '../shared/legends-special.js'
import { gameXp } from './legends-graphics/development.js'
import { Illustration } from './legends-illustration.jsx'
import { readDemoTraining } from './legends-demo.js'

const cues={
  freestyle:[
    ['Pallstart','Tryck ifrån explosivt och sträck dig genom vattenytan.',['Ladda','Tryck ifrån','Sträck ut']],
    ['Uppgång','Håll linjen genom sista kicken och ta första draget utan andning.',['Kicka','Fånga','Dra']],
    ['Sextaktskick','Sätt tre sparkar per armtag. Markera första sparken i varje tretakt.',['Höger','Vänster','Höger']],
    ['Axelrotation','Låt axlarna driva och vrid huvudet åt sidan för luft.',['Fånga','Rotera','Sträck fram']],
    ['Voltvändning','Dra in hakan och knäna. Sätt fötterna mot väggen och skjut ifrån.',['Rulla','Sätt fötter','Skjut ifrån']],
  ],
  breaststroke:[
    ['Pallstart','Samla kraft och gå in genom ett litet hål i ytan.',['Ladda','Tryck ifrån','Sträck ut']],
    ['Svaldrag','Gör en fjärilskick, dra hela vägen till låren och glid innan uppgången.',['Kicka','Dra till låren','Glid']],
    ['Bröstbenspark','Dra hälarna mot sätet, vinkla ut fötterna och slå ihop benen.',['Hälar upp','Vinkla ut','Slå ihop']],
    ['Svep och tajming','Kom upp med bröstet i insvepet. Skjut fram händerna och avsluta sparken i linje.',['Svep in','Skjut fram','Sparka']],
    ['Tvåhandsvändning','Sätt i båda händerna samtidigt och dra upp knäna mot magen.',['Sätt i','Dra in knäna','Skjut ifrån']],
  ],
  backstroke:[
    ['Ryggstart','Dra dig upp mot väggen, tryck ifrån och lyft höften i bågen.',['Dra upp','Tryck ifrån','Lyft höften']],
    ['Uppgång på rygg','Behåll sträckningen och låt sista kicken gå över i första armtaget.',['Sträck ut','Kicka','Dra']],
    ['Ryggkick','Låt sparken gå hela vägen ut i mjuka fotleder. Växla ben i rytm.',['Höger','Vänster','Höger']],
    ['Rotation och isättning','Rulla axeln, sätt i lillfingret först och fånga vattnet.',['Rotera','Sätt i','Fånga']],
    ['Ryggvolt','Rotera över till magen, gör volten och skjut ut på rygg.',['Rotera','Rulla','Skjut ifrån']],
  ],
  butterfly:[
    ['Fjärilsstart','Driv framåt från pallen och samla kroppen i en lång linje.',['Ladda','Tryck ifrån','Sträck ut']],
    ['Delfinkick','Låt vågen börja i bröstryggen och fortsätta hela vägen ut i tårna.',['Bröst','Höft','Fötter']],
    ['Dubbelkick','Första kicken vid isättningen, andra när händerna trycker bakåt.',['Första kick','Tryck bakåt','Andra kick']],
    ['Andning och rytm','Ta luft framåt och låt huvudet gå ner före händerna.',['Dra','Andas','Huvud ner']],
    ['Tvåhandsvändning','Sätt i båda händerna och samla knäna mot magen före frånskjutet.',['Sätt i','Samla knäna','Skjut ifrån']],
  ],
}
const cue=(stroke,part)=>cues[stroke][parts.indexOf(part)]
const amount=n=>gameXp(n).toLocaleString('sv-SE')
const preview=stroke=>strokes.includes(stroke)?stroke:'freestyle'

function TimeGain({stroke,pool,distance,change,model,progress,special,curve,lastPass}){
  const compare=points=>trainingTime(stroke,distance,pool,model,{...progress.now,special:points,strokeCurve:curve})
  const times=progress.now&&compare(special)
  // Hold general skills fixed here too, even if the latest pass improved them.
  const delta=times&&lastPass?.stroke===stroke?times.saved-compare(lastPass.before).saved:null
  const note=!curve[stroke]?'Klubben har stängt av tidsvinsten för det här simsättet.':
    !totalStroke(special,stroke)?'Träna ett moment för att börja sänka din tid.':
    delta>0?<b>Senaste passet gav {savedSeconds(delta)} på den här distansen.</b>:
    distance===pool?'En längd utan vändning. Här ger vändningsträning ingen tidsvinst.':
    delta===0?'Passet gav Gainz. Tidsvinsten har ännu inte ökat en hel hundradel.':
    'Beräknade tider med samma form, utrustning och tajming.'
  return <section className="spec-gain spec-target" aria-label="Tidsvinst av specialträning">
    <div className="spec-gain-main" aria-live="polite" aria-atomic="true">
      <svg viewBox="0 0 40 44" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true">
        <circle cx="20" cy="24" r="17"/><path d="M16 2h8m-4 0v5m12 4 3-3M20 24l8-8"/><circle cx="20" cy="24" r="1.8"/>
        <path d="M9 24a11 11 0 0 1 11-11" opacity=".55"/>
      </svg>
      <div><h3>Din tidsvinst</h3>
        <strong key={times?.saved}>{times?savedSeconds(times.saved):'–'}</strong>
      </div>
    </div>
    <div className="spec-gain-clock">
      <div><span>Utan specialträning<b>{kmTime(times?.baseline)}</b></span>
        <i aria-hidden="true">→</i><span>Med specialträning<b>{kmTime(times?.current)}</b></span></div>
      <small>{times?note:progress.error?<button type="button" onClick={progress.refresh}>Hämta tider igen</button>:'Beräknar tider…'}</small>
    </div>
    <div className="spec-between">
      <label>Distans<select value={distance} onChange={e=>change({pool,distance:+e.target.value})}>
        {distances[stroke].map(n=><option key={n} value={n}>{n} m</option>)}</select></label>
      <label>Bassäng<select value={pool} onChange={e=>change({distance,pool:+e.target.value})}>
        {[25,50].map(n=><option key={n} value={n}>{n} m</option>)}</select></label>
    </div>
  </section>
}

function Goal({stroke,goal,book,busy,save,trial,pool,distance,change}){
  const matches=goal&&goal.distance===distance&&goal.pool===pool
  const [time,input]=useState(matches?kmTime(goal.time):'')
  const [editing,edit]=useState(!goal)
  const best=book&&recordsFor(book,trialKey(pool,{distance,stroke})).best?.total
  const value=parseRecordTime(time)
  const valid=value>=distance*25&&value<=distance*600
  const reached=best&&valid&&best<=value
  async function submit(next){
    if(await save({action:'special-goal',stroke,pool,distance,time:next}))edit(!next)
  }
  return <section className="spec-card spec-target">
    <div className="spec-between"><h3>Mitt tidsmål</h3>
      {!editing&&<button type="button" onClick={()=>edit(true)}>Ändra</button>}
    </div>
    <small>{distance} m {strokeName(stroke).toLowerCase()} · {pool} m bassäng</small>
    {editing?<form onSubmit={e=>{e.preventDefault();if(valid)submit(value)}}>
      <label>Måltid<input type="text" maxLength="8" placeholder={distance===50?'32,00':'1:12,50'} value={time} onChange={e=>input(e.target.value.trim())}/></label>
      {time&&!valid&&<small role="alert">Ange en rimlig tid för distansen, till exempel {kmTime(distance*68)}.</small>}
      <button type="submit" disabled={!valid||busy}>{goal&&!matches?'Ersätt mitt tidigare mål':'Spara mål'}</button>
      {goal&&<div className="spec-between">
        <button type="button" disabled={busy} onClick={()=>{change(goal);input(kmTime(goal.time));edit(false)}}>Avbryt</button>
        <button type="button" disabled={busy} onClick={()=>submit(null)}>Ta bort mål</button></div>}
    </form>:!matches?<button type="button" onClick={()=>change(goal)}>Visa sparat mål · {goal.distance} m i {goal.pool} m bassäng</button>:<>
      <strong className="spec-time">{kmTime(goal.time)}</strong>
      {best&&<b className="spec-gap">{reached?'★ Målet är nått!':kmTime(best-value)+' s kvar till målet'}</b>}
    </>}
    <div className="spec-between"><span>Mitt PB</span><strong>{book?best?kmTime(best):'Inget lopp ännu':'–'}</strong></div>
    <button className="sc-primary" disabled={busy} type="button" onClick={()=>trial({stroke,distance},pool)}>Testa {distance} m i 3D →</button>
  </section>
}

function Beat({stroke,part,index,tap}){
  const marker=useRef(null),tick=useRef(null),readyAt=useRef(0)
  const {period,center}=targetFor(stroke,part,index)
  useLayoutEffect(()=>{
    let frame
    const start=performance.now()
    readyAt.current=start+150
    const draw=now=>{
      tick.current=Math.round(period-Math.abs(period-(Math.max(0,now-start)%(period*2))))
      marker.current.style.left=(100*tick.current/period)+'%'
      frame=requestAnimationFrame(draw)
    }
    draw(start)
    return ()=>cancelAnimationFrame(frame)
  },[period])
  return <>
    <div className="spec-lane" aria-hidden="true">
      <div style={{left:100*(center-.105)+'%'}}/><i ref={marker}/>
    </div>
    <button type="button" className="sc-primary" onClick={()=>performance.now()>=readyAt.current&&tap(tick.current,Math.abs(tick.current/period-center)<=.105)}>
      {cue(stroke,part)[2][index]} · {index+1} / 3</button>
  </>
}

function Drill({round,finish,cancel,busy}){
  const {part,stroke}=round
  const [name,guide,steps]=cue(stroke,part)
  const [attempts,set]=useState([])
  const done=attempts.length===steps.length
  const hits=attempts.filter(a=>a.hit).length
  function tap(ms,hit){
    const next=[...attempts,{ms,hit}]
    set(next)
    if(next.length===steps.length)finish(next.map(a=>a.ms),hits+Number(hit))
  }
  return <section className="spec-card spec-drill">
    <small>{strokeName(stroke)} · {round.roundId?'Träningspass':'Fri övning'}</small>
    <h2>{name}</h2><p>{guide}</p>
    <div className="spec-steps">{steps.map((s,i)=><b key={i} data-active={attempts.length===i} data-hit={attempts[i]?.hit}>
      {attempts[i]?(attempts[i].hit?'✓ ':'× '):i+1+'. '}{s}</b>)}</div>
    {done?<button type="button" disabled={busy} onClick={()=>finish(attempts.map(a=>a.ms),hits)}>{busy?'Sparar passet…':'Försök spara igen'}</button>:
      <><p>Tryck när markören är i det gröna fältet.</p><Beat key={attempts.length} {...{stroke,part,tap}} index={attempts.length}/></>}
    <button disabled={busy} type="button" onClick={cancel}>{done?'Tillbaka':'Avbryt passet'}</button>
  </section>
}

function FavoriteControl({center,editing,edit,busy,commit,Icon}){
  const {favoriteStroke:current,favoriteStatus:status,specialPrices:rules}=center
  const [picked,pick]=useState(null)
  const {changes,bonus}=rules.favorite
  const reset=new Date(status.reset+'T12:00:00').toLocaleDateString('sv-SE',{day:'numeric',month:'long'})
  const allowance=!current?'Första valet är gratis':!changes?'Din tränare kan hjälpa dig att byta':
    !status.left?'Nästa byte på måndag '+reset:status.left+(status.left===1?' byte':' byten')+' kvar den här veckan'
  const benefit=id=>'+'+specialtyPercent(id,bonus).toLocaleString('sv-SE')+' % Gainz'+(id==='medley'?' i varje simsätt':'')
  return <section className="spec-fav" aria-label="Mitt specialsimsätt">
    <div className="spec-fav-head">
      <div>
        <strong><i aria-hidden="true">★</i> {current?strokeName(current):'Välj specialitet'}</strong>
        {current&&bonus>0&&<b>{benefit(current)}</b>}
        <small>{allowance}</small>
      </div>
      {(!current||status.left>0)&&<button type="button" disabled={busy} aria-expanded={editing}
        onClick={()=>{pick(null);edit(!editing)}}>{editing?'Avbryt':current?'Byt specialsimsätt':'Välj simsätt'}</button>}
    </div>
    {editing&&<div className="spec-fav-editor">
      <h3>{current?'Vad vill du byta till?':'Vilket är ditt specialsimsätt?'}</h3>
      <p>Du behåller alla Gainz, nivåer och personliga rekord. Valet gäller framåt och kostar ingen energi.</p>
      <div className="spec-fav-choices" role="group" aria-label="Välj ny specialitet">
        {favoriteStrokes.map(id=><button type="button" key={id} disabled={busy||id===current}
          aria-pressed={id===(picked||current)} onClick={()=>pick(id)}>
          <Icon stroke={id}/><strong>{strokeName(id)}</strong>
          <small>{id===current?'★ Nuvarande':id==='medley'?'Alla fyra':'Nivå '+strokeLevel(totalStroke(center.special,id))}</small>
        </button>)}
      </div>
      <div className="spec-fav-confirm">
        <p aria-live="polite">{picked&&bonus>0?benefit(picked)+(picked==='medley'?'':' i '+strokeName(picked).toLowerCase())+'. ':''}
          {current&&status.left===1?'Nästa byte blir möjligt måndag '+reset+'.':bonus>0&&!picked?'Medley delar bonusen lika mellan alla fyra simsätten.':''}</p>
        <button type="button" className="sc-primary" disabled={busy||!picked||picked===current} onClick={()=>commit(picked)}>
          {busy?'Sparar…':picked?(current?'Byt till ':'Välj ')+strokeName(picked).toLowerCase():'Bekräfta val'}</button>
      </div>
    </div>}
  </section>
}

export default function SpecialTraining({homeLabel='Simhallen',player,progress,session,guard,initialStroke,initialPool,initialDistance,initialPart,advise,changeFavorite,demoRecords,demoKey,save,back,trial,Icon}){
  const [stroke,choose]=useState(preview(initialStroke||progress.data?.now?.ambition?.stroke||player.model.favoriteStroke))
  const [selected,select]=useState(initialPart||null)
  const [center,show]=useState(null)
  const [course,setCourse]=useState(initialDistance?{stroke,pool:initialPool,distance:initialDistance}:null)
  const [forecast,expand]=useState(false)
  const station=useRef(null)
  const [lastPass,setLastPass]=useState(null)
  const [changing,edit]=useState(!!changeFavorite)
  const editing=changing&&!!center&&(!center.favoriteStroke||center.favoriteStatus.left>0)
  const [round,play]=useState(null)
  const [receipt,tell]=useState('')
  const [busy,wait]=useState(false)
  const [error,fail]=useState('')
  const [book,update]=useState(null)
  const [pbError,report]=useState(false)
  const lock=useRef(false),root=useRef(null)
  const request=async body=>{
    if(lock.current)return
    lock.current=true;wait(true);fail('');tell('')
    try{
      const data=await session.ask(body)
      if((body.action==='special-end'||body.action==='coach-train')&&
        totalStroke(data.center.special,stroke)>totalStroke(center.special,stroke)){
        setLastPass({stroke,before:center.special})
      }
      show(data.center)
      return data
    }catch(e){fail(e.message||'Kunde inte nå simhallen.')}
    finally{lock.current=false;wait(false)}
  }
  useEffect(()=>{
    request({action:'center'})
    let active=true
    if(save)save({action:'trial-open'}).then(data=>{if(active)update(data.book)}).catch(()=>{if(active)report(true)})
    else{
      const demo=demoRecords.current||readDemoTraining(demoKey&&demoKey+'-records')
      update({tests:demo?.tests,km:demo?.tourBook})
    }
    return ()=>{active=false}
  },[])
  useLayoutEffect(()=>{
    guard.current=()=>!lock.current&&(!round||window.confirm('Avbryt övningen?'))
    if(round)root.current?.scrollIntoView({block:'nearest'})
    return ()=>{guard.current=null}
  },[guard,round])
  useNewEnergyDay(progress.day,busy||!!round||!!error,()=>request({action:'center'}))
  const recommended=weakest(center?.special,stroke)
  const part=selected||recommended
  const rules=specialRules(center?.specialPrices||session.rules)
  const price=rules[part]
  const extra=center&&strokeBonus(center,stroke,price.gainz,favoriteRate(center.favoriteStroke,stroke,rules))
  const [name,guide]=cue(stroke,part)
  const total=totalStroke(center?.special,stroke)
  const goal=center?.strokeGoals?.[stroke]
  const target=center?.ambition
  const record=target?.kind==='record'&&target.stroke===stroke&&target
  const {distance,pool}=course?.stroke===stroke?course:record||goal||{distance:50,pool:initialPool||25}
  const change=({distance,pool})=>setCourse({stroke,distance,pool})
  const seeDrill=()=>requestAnimationFrame(()=>station.current?.scrollIntoView({block:'center'}))
  useEffect(()=>{if(initialPart&&center)seeDrill()},[initialPart,!!center])
  async function commit(id){
    const data=await request({action:'special-change',stroke:id,avatarRevision:player.revision})
    if(!data)return
    edit(false)
    if(strokes.includes(id))choose(id)
    select(null)
    tell('★ '+strokeName(id)+' är ditt nya specialsimsätt. Alla tidigare framsteg finns kvar.')
  }
  async function begin(paid){
    if(!paid){tell('');play({stroke,part});return}
    const data=await request({action:'special-start',part,stroke,price})
    if(data)play({stroke,part,roundId:data.roundId})
  }
  async function finish(moves,hits){
    const data=round.roundId&&await request({action:'special-end',roundId:round.roundId,moves})
    if(round.roundId&&!data)return
    const points=data?.result.gainz||0
    const bonus=data?.result.strokeBonus||0
    const level=strokeLevel(total)
    tell((hits===3?'Perfekt! ':'')+hits+' av 3 träffar i '+name.toLowerCase()+
      (points?' · +'+points+' Gainz · +'+amount(points)+' XP'+(bonus?' · ★ +'+bonus+' extra i '+strokeName(stroke).toLowerCase():'')+
        (strokeLevel(total+points+bonus)>level?' · Ny nivå!':''):' · Fri övning'))
    select(null);play(null)
  }
  return <section className="spec" ref={root} aria-label="Specialträning">
    <div className="spec-between">
      <button type="button" disabled={busy} onClick={()=>guard.current()&&back()}>← {homeLabel}</button>
      <b className="spec-bank">ϟ {center?.energy??'–'} energi</b>
    </div>
    <div className="spec-hero"><Illustration model={player.model} view="face"/>
      <div><small>{player.nickname} · {classLabel(playerCategory(player.model))}</small><h2>Specialträning</h2></div>
    </div>
    {error&&<p role="alert">{error} {!round&&<button type="button" disabled={busy} onClick={()=>request({action:'center'})}>Hämta igen</button>}</p>}
    {round?<Drill {...{round,busy,finish}} cancel={()=>play(null)}/>:!center?!error&&<p role="status">Hämtar dina simsätt…</p>:<>
      <FavoriteControl {...{center,editing,edit,busy,commit,Icon}}/>
      {receipt&&!editing&&<div className="spec-receipt" role="status">{receipt}</div>}
      {!editing&&<>
      <div className="spec-nav" role="group" aria-label="Välj simsätt">
        {strokes.map(id=>{
          const gainz=totalStroke(center.special,id)
          return <button type="button" key={id} disabled={busy} aria-pressed={id===stroke} onClick={()=>{choose(id);setCourse(null);select(null);tell('')}}>
            <Icon stroke={id}/><strong>{strokeName(id)} {center.favoriteStroke===id&&<em>★</em>}</strong>
            <small>Nivå {strokeLevel(gainz)}</small><progress max="100" value={gainz%100}/>
          </button>
        })}
      </div>
      <TimeGain model={player.model} curve={rules.curve} special={center.special} {...{stroke,pool,distance,change,progress,lastPass}}/>
      {progress.now&&<details className="sf-more" onToggle={e=>expand(e.currentTarget.open)}>
        <summary>Så byggs din fart · Min målprognos</summary>
        {forecast&&<SpeedPanel {...{player,progress,busy}} demo={!save} bound={{stroke,distance,pool}}
          advise={tip=>{
            if(tip.screen!=='special')return advise(tip)
            select(tip.part||null);seeDrill()
          }}/>}
      </details>}
      <CoachPlan key={stroke} stroke={stroke} busy={busy} center={center} send={request} label={part=>cue(stroke,part)[0]}/>
      <div className="spec-layout">
        <section className="spec-card">
          <div className="spec-between"><h3>{strokeName(stroke)}</h3><span>{100-total%100} Gainz till nivå {strokeLevel(total)+1}</span></div>
          <div className="spec-parts">{parts.map(id=>{
            const n=center.special?.[stroke]?.[id]||0
            return <button type="button" key={id} aria-pressed={part===id} disabled={busy} onClick={()=>{select(id);tell('')}}>
              <span>{cue(stroke,id)[0]}</span><progress max="100" value={skillCurve(n,rules.curve.pace)*100}/><b>{n} Gainz</b>
            </button>
          })}</div>
          <div className="spec-tip" ref={station}>
            <small>{part===recommended?'Förslag · Minst tränat':'Valt moment'} · {specialties[part].label}</small>
            <h3>{name}</h3><p>{guide}</p>
            <div className="spec-between"><b>+{price.gainz+extra} Gainz i {strokeName(stroke).toLowerCase()} · +{amount(price.gainz)} XP</b>
              <span>{extra?'★ '+extra+' i bonus':'3 tryck'}</span></div>
            <button type="button" className="sc-primary" disabled={busy||center.energy<price.energy} onClick={()=>begin(true)}>
              {center.energy<price.energy?'Saknar '+(price.energy-center.energy)+' energi':'Träna · '+price.energy+' energi →'}</button>
            <button type="button" disabled={busy} onClick={()=>begin(false)}>Öva gratis utan Gainz</button>
          </div>
        </section>
        <div>
          <Goal key={[stroke,pool,distance].join('-')} {...{stroke,goal,book,busy,trial,pool,distance,change}} save={request}/>
          {pbError&&<p role="alert">Kunde inte läsa ditt PB. Försök igen från simhallen.</p>}
          <aside className="spec-card"><h3>Så utvecklas du</h3>
            <p>Varje 100 Gainz höjer nivån i ditt simsätt. Träna alla fem moment. Varje moment ger mest fart i början.</p>
            <p>Tidsvinsten är beräknad med samma utrustning, form och tajming. Ditt PB ändras först när du simmar ett snabbare lopp.</p>
            {rules.favorite.bonus>0&&<p>Bonusen räknas bara i simsättet. Delar av en poäng sparas till nästa pass i samma simsätt. XP och energikostnad är oförändrade.</p>}
            <p>Du får hela belöningen när du gör klart passet, även om du missar. Fri övning kostar ingenting.</p>
          </aside>
        </div>
      </div>
      </>}
    </>}
  </section>
}
