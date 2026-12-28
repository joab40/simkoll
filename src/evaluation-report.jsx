import React, { useState } from 'react'
import { evaluationQuestions, evaluationRoles, evaluationMetric, minimumAnswers, percent, evaluationNotes,
  areas, areaMean, criteria, applies } from '../shared/evaluation.js'
import { evaluationDate } from './evaluation-request.js'

const roles = Object.keys(evaluationRoles)
const participants = round => roles.filter(role=>round[role].total>0)
const questions = Object.fromEntries(roles.map(role=>[role,evaluationQuestions(role)]))
const result = (report,role,id) => evaluationMetric(questions[role][id-1],report.counts[role]?.[id])
const smallBase = 'För få svar'
const decimal = n => n.toFixed(2).replace('.',',')
const ratio = (n,total) => n+' av '+total+' · '+percent(n,total)
function agreement(m) {
  return m ? ratio(m.values[3]+m.values[4],m.valid) : smallBase
}

export function Participation({round}) {
  return <div className="ev-pair">
    {participants(round).map(role=>{
      const {received,total}=round[role]
      return <section className="ev-base" key={role}>
        <div className="ev-line"><b>{evaluationRoles[role]}</b><span>{percent(received,total)} svarsfrekvens</span></div>
        <div className="ev-line"><strong>{received} av {total}</strong><small>{total-received} utan svar</small></div>
        <div className="ev-bar"><i style={{width:received*100/total+'%'}}/></div>
      </section>
    })}
  </div>
}

function Decision({report,round}) {
  const vote=questions.swimmer[18]
  return <section className="ev-section">
    <h3>{round.forms?'Fortsatt användning':vote.text}</h3>
    <div className="ev-pair">
      {participants(round).map(role=>{
        const metric=result(report,role,19)
        return <div key={role}>
          <div className="ev-line ev-subtitle"><strong>{evaluationRoles[role]}</strong><small>{round[role].received} svar</small></div>
          {round.forms && <p>{round.forms[role][18]}</p>}
          {metric ? <>
            <b className="ev-vote">{agreement(metric)} svarar ja</b>
            <div className="ev-bar ev-split" aria-hidden="true">{metric.values.map((n,i)=><i key={i} style={{flex:n}}/>)}</div>
            {vote.options.map((s,i)=><div className="ev-choice" key={s}><i/><span>{s}</span>
              <b>{metric.values[i]}</b><span>{percent(metric.values[i],metric.answered)}</span></div>)}
          </> : <p>{smallBase}</p>}
        </div>
      })}
    </div>
    <p className="ev-muted">”Förmodligen” och ”Absolut” räknas som stöd, även bland dem som aldrig provat. {!round.coach.total?'':round.coach.received===4?'Ett av fyra tränarsvar motsvarar 25 procentenheter.':'Titta särskilt på antalet tränarsvar.'}</p>
  </section>
}

function Areas({round,report}) {
  return <section className="ev-section">
    <h3>Hur väl nådde vi pilotens mål?</h3>
    <p className="ev-muted">Lokala riktmärken för diskussion. Minst 80 % svarsfrekvens, 80 % för fortsatt användning och 4 av 5 för användarvänlighet, träningsnytta och trygghet.</p>
    <div className="ev-pair">{participants(round).map(role=>{
      const {received,total}=round[role]
      const support=result(report,role,19)
      const rows=[
        ['Svarsfrekvens',100*received/total,criteria.response],
        ['Vill använda nästa termin',support?100*(support.values[3]+support.values[4])/support.valid:null,criteria.continuation],
        ...areas(role).map(([label,ids])=>[label,areaMean(role,report.counts[role],ids),({4:criteria.ease,8:criteria.benefit,17:criteria.safety})[ids[0]]]),
      ]
      return <div key={role}>
        <strong className="ev-subtitle">{evaluationRoles[role]}</strong>
        {rows.map(([label,value,target],i)=><div className="ev-finding" key={label}>
          <span>{label}</span>
          {value===null?<small>{smallBase}</small>:<b>
            {i<2?Math.round(value)+' %':decimal(value)}
            {target&&<span className={value>=target?'ev-met':'ev-below'}>{value>=target?'Nått':'Under'}</span>}
          </b>}
        </div>)}
      </div>
    })}</div>
    <p className="ev-muted">Skala 1–5. Varje fråga i ett område väger lika. ”Vet inte” och överhoppade frågor ingår inte i medelvärdet. Saknar en fråga tillräckligt många bedömningar döljs hela områdets värde.</p>
  </section>
}

function Signals({report,round}) {
  return <section className="ev-section">
    <h3>Delaktighet, återkoppling och press</h3>
    <p className="ev-muted">Andel som valde 4 eller 5 av dem som gjorde en bedömning. Press redovisas separat. Följ upp även enstaka signaler.</p>
    <div className="ev-pair">{participants(round).map(role=>{
      const focus=role==='coach'?['Stöd i planeringen','Återkopplar om svaren','Följer upp egna mål','Mindre administration']
        :['Förstår träningen bättre','Tränaren tar hänsyn till svaren','Väljer själv nästa steg','Kan påverka träningen']
      const pressure=result(report,role,18)
      return <div key={role}>
        <strong className="ev-subtitle">{evaluationRoles[role]}</strong>
        {[8,13,15,16].map((id,i)=><div className="ev-finding" key={id}><span>{focus[i]}</span><b>{agreement(result(report,role,id))}</b></div>)}
        <div className="ev-finding ev-pressure"><span>{role==='coach'?'Press att följa upp':'Press att rapportera'}</span><b>{agreement(pressure)}</b></div>
        {pressure?.values[2]>0&&<small>Ytterligare {pressure.values[2]} svarade ”Stämmer delvis”.</small>}
      </div>
    })}</div>
  </section>
}

function Priorities({report,round}) {
  return <section className="ev-section">
    <h3>Vad vill deltagarna prioritera?</h3>
    <div className="ev-pair">{participants(round).map(role=><div key={role}>
      <strong className="ev-subtitle">{evaluationRoles[role]}</strong>
      {[20,3].map(id=>{
        const m=result(report,role,id)
        const sorted=m?.values.map((n,i)=>[questions[role][id-1].options[i],n]).filter(([,n])=>n).sort((a,b)=>b[1]-a[1])
        return <div key={id}><h4>{id===20?'Viktigaste funktionerna':'Vanliga svar om hinder'}</h4>
          {sorted ? sorted.filter(([,n],i)=>i<3||n===sorted[2][1]).map(([label,n])=>
            <div key={label} className="ev-finding"><span>{label}</span><b>{ratio(n,m.answered)}</b></div>) : <p>{smallBase}</p>}
        </div>
      })}
    </div>)}</div>
    <p className="ev-muted">Tre vanligaste valen per fråga, inklusive delade placeringar. Det gick att välja flera svar.</p>
  </section>
}

function Usage({usage}) {
  if (!usage) return <p className="ev-muted">Ingen separat användningsstatistik för den här omgången. Det krävs ett gruppurval med minst fem simmarprofiler.</p>
  const {groups,profiles,active,first,last,reporters,reports,planners}=usage
  return <section className="ev-section">
    <h3>Registrerad användning under testperioden</h3>
    <p className="ev-muted">{profiles} {usage.selected?'inbjudna':'aktiva, godkända'} simmarkonton vid öppning{groups?' i '+groups+(groups===1?' grupp':' grupper'):''}. Här ingår även den som avstod från enkäten. Ingen koppling görs till enskilda svar.</p>
    <div className="ev-pair">
      <div>
        <div className="ev-finding"><span>Aktivitet minst en dag</span><b>{ratio(active,profiles)}</b></div>
        <div className="ev-finding"><span>Pass i veckoplaneringen</span><b>{ratio(planners,profiles)}</b></div>
        <div className="ev-finding"><span>Skrev efterrapporter</span><b>{ratio(reporters,profiles)}</b></div>
      </div>
      <div>
        <div className="ev-finding"><span>Efterrapporter om träning</span><b>{reports} totalt</b></div>
        {first!=null && <>
          <div className="ev-finding"><span>Aktiva första 14 dagarna</span><b>{ratio(first,profiles)}</b></div>
          <div className="ev-finding"><span>Aktiva sista 14 dagarna</span><b>{ratio(last,profiles)}</b></div>
        </>}
      </div>
    </div>
  </section>
}

function Details({role,report,round}) {
  const never=result(report,role,1)?.values[0]
  const items=evaluationQuestions(role,round.forms?.[role])
  return <section className="ev-section ev-detail">
    <h3>Frågebilaga · {evaluationRoles[role]}</h3>
    <p className="ev-muted">Andelar av alla som besvarade just den frågan. Vid flerval kan summan bli större än 100 %. Fritext ingår inte.</p>
    {items.filter(q=>q.options).map(q=>{
      const m=result(report,role,q.id)
      const offered=round[role].received-(applies(q.id,{1:0})?0:never)
      return <article key={q.id}>
        <strong>{q.id}. {q.text}</strong>
        {m ? <>
          <div className="ev-dist">{q.options.map((label,i)=><span key={label}>{label} <b>{m.values[i]} ({percent(m.values[i],m.answered)})</b></span>)}</div>
          <small>{m.answered} av {offered} svarade · {offered-m.answered} hoppade över{q.scale && ' · '+m.valid+' bedömbara · Snitt '+decimal(m.mean)}</small>
        </> : <small>{smallBase}</small>}
      </article>
    })}
    {round.forms && <article>
      <strong>Frivilliga frågor utan publicerade kommentarer</strong>
      {items.filter(q=>!q.options).map(q=><p key={q.id}>{q.id}. {q.text}</p>)}
    </article>}
  </section>
}

export default function EvaluationReport({round,report,demo=false}) {
  const [detail,toggle]=useState(false)
  const noteList=evaluationNotes.filter(([key])=>report.notes[key]?.trim())
  return <div>
    <div className="ev-line ev-toolbar">
      <label className="ev-check"><input type="checkbox" checked={detail} onChange={e=>toggle(e.target.checked)}/> Ta med frågebilaga</label>
      <button type="button" className="ev-cta" onClick={()=>window.print()}>Skriv ut / spara PDF</button>
    </div>
    <section className="ev-board">
      <header className="ev-line">
        <div><span className="ev-label">Simkoll · Styrelseunderlag</span>
          <h2>{round.title||'Utvärdering av testperioden'}</h2>
          <p>{round.seq?'Omgång #'+round.seq+' · ':''}{evaluationDate(round.from)} – {evaluationDate(round.to)}</p></div>
        {demo && <strong className="ev-demo-tag">Exempel · Fiktiva svar</strong>}
      </header>
      <Participation round={round}/>
      <p className="ev-muted">Frivillig enkät {evaluationDate(round.opened)} – {evaluationDate(round.closed)}. Svarsfrekvensen bygger på antalet {round.forms?'inbjudna konton':'skapade koder'}. De som avstod kan tycka annorlunda.</p>
      <Decision report={report} round={round}/>
      <Areas report={report} round={round}/>
      <Signals report={report} round={round}/>
      <section className="ev-section ev-notes">
        <h3>Underlag för beslut om nästa termin</h3>
        <p>Väg fortsatt användning, en tidsbegränsad förändring och avslut mot varandra. Vem följer upp beslutet och när?</p>
        {noteList.length>0 ? <div className="ev-pair">{noteList.map(([key,label])=><article key={key}><strong>{label}</strong><p>{report.notes[key]}</p></article>)}</div>
          : <p className="ev-muted">Klubben har ännu inte lagt in sin bedömning av nytta, hinder, kostnad och arbetstid.</p>}
      </section>
      <Priorities report={report} round={round}/>
      <Usage usage={report.usage}/>
      <section className="ev-section">
        <h3>Så tolkar vi resultatet</h3>
        <p className="ev-muted">Frågorna är forskningsinspirerade och lokalt anpassade. De mäter upplevelser och kan inte visa om Simkoll gör någon snabbare. Varje fråga behöver {minimumAnswers.swimmer} bedömbara simmarsvar eller {minimumAnswers.coach} tränarsvar. Roller redovisas var för sig. Den som aldrig provat fick frågor 1, 3, 19, 22 och 23.</p>
        {participants(round).some(role=>round.forms?.[role]?.some((text,i)=>text!==questions[role][i].text)) &&
          <p className="ev-muted">Omgången innehåller anpassade formuleringar. Kontrollera frågebilagan före jämförelser.</p>}
        <p className="ev-muted">Fråga 4, 6 och 7 gäller användarvänlighet, 5 funktioner, 8–11 träningsnytta, 12–13 kommunikation, 14–16 motivation och eget ansvar för simmare, 14–15 delaktighet och mål samt 16 administration för tränare. Fråga 17 gäller trygghet och 18 press. Målen jämförs före avrundning.</p>
      </section>
      {detail && participants(round).map(role=><Details key={role} role={role} report={report} round={round}/>)}
    </section>
  </div>
}
