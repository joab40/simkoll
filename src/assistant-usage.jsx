import React from 'react'
import { legendsAiFeatures } from '../shared/legends-chat.js'
import { formatAssistantBytes } from '../shared/swimmer-assistant.js'
import './assistant-usage.css'

const number = value => Number.isFinite(value) ? value.toLocaleString('sv-SE') : 'Saknas'
const dollars = value => value == null ? 'Kostnad saknas' : `${value.toLocaleString('sv-SE', { minimumFractionDigits: 4, maximumFractionDigits: 6 })} USD`
export function AssistantDataSize({ sizes, requestBytes, packing, budget }) {
  if (!sizes) return null
  return <section className="assistant-data-size" aria-label="Datamängd"><h4>Datamängd inför nästa fråga</h4><dl>
    <div><dt>Hämtat från databasen</dt><dd>{number(sizes.databaseRows)} rader · {formatAssistantBytes(sizes.databaseJsonBytes)}</dd><small>{number(sizes.databaseRequests)} läsningar{sizes.databaseFailedRequests ? ` · ${sizes.databaseFailedRequests} misslyckade` : ''}</small></div>
    <div><dt>Utvalt analysunderlag</dt><dd>{number(sizes.sourceRecords)} källposter · {formatAssistantBytes(sizes.contextBytes)}</dd><small>{packing ? `${formatAssistantBytes(packing.packedContextBytes)} efter förlustfri packning · ${packing.originalContextBytes ? Math.round(packing.savedBytes / packing.originalContextBytes * 100) : 0} % mindre` : 'Efter urval och bearbetning'}</small></div>
    <div><dt>Hela begäran till OpenAI</dt><dd>{formatAssistantBytes(requestBytes)}</dd><small>Underlag + fråga + dialog + instruktioner</small></div>
  </dl><p>UTF-8 JSON, inte databasens lagringsutrymme eller antal tokens. Rader kan överlappa mellan kategorier. Underlaget skickas på nytt vid varje fråga. Exakta tokens och uppskattad kostnad visas efter svaret.</p>
    {packing && <details className="assistant-packing"><summary>Storlek per kategori · inga hämtade källposter borttagna</summary><p>Upprepade fältnamn och värden delas mellan poster. Datum, värden, fritext och källreferenser bevaras. Tabellen visar endast källposternas storlek; gemensamma dagsvärden och metadata tillkommer ovan. Eventuella hämtningsluckor visas separat i varningarna.</p><div className="assistant-size-table"><table><caption>Källposter före och efter packning</caption><thead><tr><th>Kategori</th><th>Poster</th><th>Före</th><th>Efter</th></tr></thead><tbody>{packing.categories.map(category => <tr key={category.key}><th scope="row">{category.label}</th><td>{number(category.records)}</td><td>{formatAssistantBytes(category.sourceBytes)}</td><td>{formatAssistantBytes(category.packedSourceBytes)}</td></tr>)}</tbody></table></div></details>}
    {budget && <div className="assistant-token-budget"><h4>{budget.allowed ? 'Underlaget ryms i modellens säkerhetsbudget' : 'Underlaget behöver anpassas'}</h4><dl><div><dt>Lokalt uppskattad indata</dt><dd>{number(budget.estimatedInputTokens)} tokens</dd><small>Underlag + instruktioner, utan din nya fråga eller dialog</small></div><div><dt>Indatabudget · {budget.model}</dt><dd>{number(budget.inputBudget)} tokens</dd><small>Kontextfönster {number(budget.contextWindow)} · kapacitetsprofil {budget.checkedOn || 'saknas'}</small></div><div><dt>Reserverat utrymme</dt><dd>{number(budget.outputReservation)} för utdata</dd><small>+ {number(budget.safetyMargin)} tokens säkerhetsmarginal</small></div></dl><p>Uppskattning med lokal o200k-tokenisering{budget.proxy ? ' som proxy för vald modell, med extra säkerhetsmarginal' : ''}, inte exakt fakturerad användning. Ingen tokenräkning skickas till OpenAI. Hela frågan och dialogen kontrolleras igen före varje sändning. Modellen får inte klippa bort indata automatiskt.</p></div>}
  </section>
}
export function AssistantUsage({ telemetry, model }) {
  if (!telemetry) return null
  return <footer className="assistant-usage" aria-label="Användning för detta anrop"><strong>{model || 'Simmarassistent'} · {dollars(telemetry.estimatedCostUsd)}</strong><p>{telemetry.usageKnown ? `${number(telemetry.inputTokens)} tokens in · ${number(telemetry.outputTokens)} ut · ${number(telemetry.totalTokens)} totalt` : 'Tokenanvändning saknas – inte noll.'}</p><small>{formatAssistantBytes(telemetry.requestBytes)} skickad JSON · {number(telemetry.historyMessages)} tidigare dialogmeddelanden</small><details><summary>Beräkning & datamängd</summary><p>{number(telemetry.databaseRows)} hämtade rader ({formatAssistantBytes(telemetry.databaseJsonBytes)}) · {number(telemetry.sourceRecords)} källposter ({formatAssistantBytes(telemetry.contextBytes)}).{telemetry.packedContextBytes != null && ` Packat underlag: ${formatAssistantBytes(telemetry.packedContextBytes)} · ${formatAssistantBytes(telemetry.packingSavedBytes)} sparat utan borttagna poster.`}</p>{telemetry.estimatedInputTokens != null && <p>Lokal uppskattning före anropet: {number(telemetry.estimatedInputTokens)} indatatokens · säkerhetsbudget {number(telemetry.inputTokenBudget)}. Faktisk användning från leverantören visas ovan.</p>}<p>{number(telemetry.cachedInputTokens)} cachelagrade indatatokens · {number(telemetry.reasoningTokens)} resonemangstokens. Dessa ingår redan i in-/utdatatotalerna.</p><p>Uppskattning i USD med Standard-priser, all indata räknad som ej cachelagrad. Cache-rabatter, regionala påslag och andra faktureringsjusteringar ingår inte. Saknad användning, okänd prislista, annan tjänstenivå eller cache-skrivavgifter ger ingen kostnadsuppskattning.</p>{telemetry.rates && <p>Prissnapshot {telemetry.pricingDate}: {telemetry.rates.input} USD in / {telemetry.rates.output} USD ut per miljon tokens. Inte en faktura.</p>}</details></footer>
}
export function AssistantUsageLog({ item }) {
  if (!item.usage_details) return null
  if (Object.hasOwn(legendsAiFeatures,item.feature)) {
    const { rates, pricingDate, usageKnown, estimatedCostUsd } = item.usage_details
    return <details className="assistant-usage"><summary>Så räknas priset</summary>
      {!usageKnown ? <p>Tokenmätning saknas för det här anropet.</p> :
        estimatedCostUsd == null || !rates ? <p>Vi saknar ett tillämpligt standardpris.</p> :
        <p>Standardpris {pricingDate} · {number(rates.input)} USD in och {number(rates.output)} USD ut per miljon tokens.
          All indata räknas till ordinarie pris utan cacherabatt. Beräknad kostnad {dollars(estimatedCostUsd)}.</p>}
    </details>
  }
  return <AssistantUsage telemetry={item.usage_details} model={item.model} />
}
