import { swimmerThemes } from './swimmer-themes.js'
import NewYearBanner from './new-year-banner.jsx'
import React, { useState } from 'react'
import { createRoot } from 'react-dom/client'
import WinterHeroDecor, { WinterTrainingBuddy } from './winter-theme.jsx'
import ChristmasHeroDecor from './christmas-theme.jsx'
import './competition-logo.css'
import './styles.css'

const params = new URLSearchParams(window.location.search)
const initialTheme = Object.hasOwn(swimmerThemes, params.get('theme')) ? params.get('theme') : 'snow'
const responseParam = params.get('responses')
const previewFeelings = ['🤩', '😌', '😌', '😌', '😌', '😌', '🙂', '🙂', '🙂', '🙂', '😌', '😌', '😌', '😌', '🙂', '😌']

function WinterPreview() {
  const [enabled, setEnabled] = useState(true), [motion, setMotion] = useState(true), [theme, setTheme] = useState(initialTheme), [notice, setNotice] = useState('')
  const winter = enabled && theme === 'snow'
  const christmas = enabled && theme === 'christmas'
  const responseCount = /^\d{1,2}$/.test(responseParam ?? '') ? Number(responseParam) : christmas ? 24 : 8
  return <div className="app-shell"><div style={{ maxWidth: 1060, margin: '20px auto 0', padding: '0 16px' }}><p>Fiktiv förhandsvisning · inga riktiga svar eller databasändringar.</p><div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'center', fontSize: 12 }}><label><input type="checkbox" checked={enabled} onChange={event => setEnabled(event.target.checked)} /> Säsongsteman</label><label><input type="checkbox" checked={motion} onChange={event => setMotion(event.target.checked)} /> Visuella effekter</label><label>Tema <select value={theme} onChange={event => setTheme(event.target.value)}>{Object.entries(swimmerThemes).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label></div></div>
    <main className={`page-content home${enabled && theme !== 'none' ? ` theme-${theme}` : ''}`}>
      <div className="swimmer-hero-carousel home-hero-carousel"><div className="swimmer-hero-track"><div className="swimmer-hero-slide">
      <section className="mood-hero">
        {winter && <WinterHeroDecor animate={motion} />}
        {enabled && theme === 'halloween' && <div className="halloween-decor" aria-hidden="true"><span className="halloween-web">🕸️</span><span className="halloween-spider">🕷️</span><span className="halloween-pumpkin pumpkin-left">🎃</span></div>}
        <div className="mood-hero-heading"><div><p className="eyebrow light">Idag i gruppen</p><h1>Så här känns det</h1>
          <div className="mood-context-slot"><p className="mood-context">Nästa tävling: SM/U–21 · 3 dagar kvar</p></div>
        </div></div>
        <div className="emoji-cloud" aria-label={`${responseCount} fiktiva svar idag`} tabIndex={responseCount > 14 ? 0 : undefined}>
          {responseCount ? Array.from({ length: responseCount }, (_, index) => <span key={index}>{previewFeelings[index % previewFeelings.length]}</span>)
            : <p>Inga svar ännu – bli först!</p>}
        </div>
        <div className="response-count"><span><strong>{responseCount}</strong> svar idag</span><span className="active-count"><strong>{Math.max(12, responseCount + 1)}</strong> profiler inne idag</span></div>
        <div className="mood-footer"><div className="star-progress" aria-label="Tre av fyra träningsstjärnor"><span className="earned">★</span><span className="earned">★</span><span className="earned">★</span><span>★</span></div><div className="streak-chip">🔥 <strong>7</strong> dagar i rad</div></div>
        {christmas && <ChristmasHeroDecor animate={motion} />}
        {enabled && theme === 'new-year' && <NewYearBanner animate={motion} />}
      </section>
      </div></div></div>
      <section className="start-card"><div><p className="eyebrow">Din stund</p><h2>Hur känns det idag?</h2><p>Ta en stund och känn efter.</p></div><div className="start-card-actions"><button type="button" className="primary-button" onClick={() => setNotice('Incheckningsknappen fungerar. Det här är bara en förhandsvisning, inget sparas.')}>Checka in →</button></div></section>
      {notice && <p role="status" style={{ padding: 12 }}>{notice}</p>}
      <section className="weekly-training-card">{winter && <WinterTrainingBuddy />}<div className="weekly-summary"><div><p className="eyebrow">Min träning den här veckan</p><h3>2 av 4 simpass · 50 %</h3><div className="session-dots"><i className="done" /><i className="done" /><i /><i /></div><small>2 simpass kvar enligt din överenskommelse</small></div><button type="button" onClick={() => setNotice('Målknappen fungerar. Inga riktiga mål läses eller ändras i förhandsvisningen.')}>Mina mål →</button></div></section>
    </main></div>
}

createRoot(document.getElementById('root')).render(params.get('viewport') === 'mobile'
  ? <main style={{ padding: 16 }}><h1>Säsongstema · mobilförhandsvisning</h1><iframe title="Säsongstema i 390 px, fiktivt demo" src={`/winter-qa.html?theme=${initialTheme}`} style={{ width: 390, maxWidth: '100%', height: 1050, border: '1px solid #c6dfe9', borderRadius: 20 }} /></main>
  : <WinterPreview />)
