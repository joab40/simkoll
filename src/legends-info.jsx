import React, { useState } from 'react'
import LegendsFaq from './legends-faq.jsx'
import './legends-info.css'

const principles = [
  {
    title: 'Utgå från simmarens egen plan',
    text: 'Vi sätter rimliga mål tillsammans. Simmaren planerar veckan i Simkoll, registrerar sina pass och funderar på vad som fungerade.',
    icon: 'M6 5h12a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3ZM8 3v4m8-4v4M3 10h18M9 15l2 2 4-4',
  },
  {
    title: 'Ge plats för vila',
    text: 'Ingen ska träna extra för spelets skull. Under en vilovecka behåller avataren sina framsteg och simmaren kan spela med sparad energi.',
    icon: 'M20.7 14.6A9 9 0 0 1 9.4 3.3 9 9 0 1 0 20.7 14.6ZM17 3v6m-3-3h6',
  },
  {
    title: 'Låt avataren vara en lek',
    text: 'Vi pratar om teknik och känsla i vattnet. Vi jämför aldrig kroppar. Avatarens kroppsform påverkar inte tiden i spelet. Simmaren kan dölja kroppens utveckling.',
    icon: 'M12 21C9 18 2 14 2 8.5a5.5 5.5 0 0 1 10-3.1 5.5 5.5 0 0 1 10 3.1C22 14 15 18 12 21Z',
  },
  {
    title: 'Lyft hela laget',
    text: 'I en lagkapp bidrar alla fyra. Vi uppmärksammar en väl tajmad växling, ett nytt försök och hur simmarna peppar varandra, oavsett placering.',
    icon: 'M2 20v-1a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v1M13 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM17 3.5a4 4 0 0 1 0 7.5m1 3.2a5 5 0 0 1 4 5V20',
  },
]

const questions = [
  'Vad märkte du i spelet som du vill prova i vattnet nästa gång?',
  'Hur kändes det när du fick till glidet efter vändningen?',
  'Vad i din plan fungerade bra den här veckan, och vad vill du ändra?',
  'Vad gjorde en lagkompis som hjälpte dig i dag?',
]

export default function LegendsInfo() {
  const [question, setQuestion] = useState(0)
  return <article className="legends-info" aria-labelledby="legends-info-title">
    <header>
      <span>Swim Legends · Vårt manifest</span>
      <h2 id="legends-info-title">Lär känna din simning</h2>
      <p>Vi vill att våra ungdomar och juniorer ska lära känna sig själva som simmare, våga prova nya saker och ha roligt tillsammans.</p>
    </header>
    <div className="li-columns">
      <ul>
        {principles.map(({ title, text, icon }) => <li key={title}>
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
            strokeLinecap="round" strokeLinejoin="round"><path d={icon} /></svg>
          <div><h3>{title}</h3><p>{text}</p></div>
        </li>)}
      </ul>
      <section className="li-example">
        <h3>Från Simkoll till spelet</h3>
        <p>Att planera veckan i Simkoll kan ge poäng i <strong>Min nivå</strong>. Varje poäng ger ett spelmynt. Genomförda pass ger energi till avatarens träning. Under Energibonusar kan ni justera startenergi, dagsenergi och fem veckobonusar. Simmaren behöver inte logga in varje dag.</p>
        <div className="li-goals">
          <h4>Olika mål, samma energi</h4>
          {[2,4].map(target => <div key={target}>
            <span>{target / 2} av {target} simpass</span>
            <strong>50 energi</strong>
            <div aria-hidden="true">
              {Array.from({ length:target }, (_,i) => <i key={i} className={i < target / 2 ? 'filled' : ''} />)}
            </div>
          </div>)}
        </div>
        <p>Båda har nått halva sitt veckomål. Aktiva mål väger lika och ger tillsammans högst 100 energi per vecka. Simmaren väljer själv hur energin används.</p>
      </section>
    </div>
    <LegendsFaq />
    <footer>
      <div>
        <span>Fråga gruppen</span>
        <p aria-live="polite">{questions[question]}</p>
      </div>
      <button type="button" onClick={()=>setQuestion(i=>(i+1)%questions.length)}>
        Nästa fråga <span aria-hidden="true">→</span>
      </button>
    </footer>
  </article>
}
