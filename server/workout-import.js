import { writeAiUsage } from './audit.js'

export const WORKOUT_FOCUS_VALUES = ['', 'fart', 'sprint', 'troskel', 'syra', 'f2_frisim', 'f2_spec', 'distans', 'teknik', 'aterhamtning', 'kondition_frisim', 'kondition_special', 'tavlingsinsim', 'tavling']

function normalizeImportedWorkoutFocus(value) {
  const focus = String(value || '').trim().toLocaleLowerCase('sv-SE').replace(/ä/g, 'a').replace(/å/g, 'a').replace(/ö/g, 'o').replace(/[\s-]+/g, '_')
  return WORKOUT_FOCUS_VALUES.includes(focus) ? focus : ''
}

export async function polishCoachNote(request, content, noteDate, activityLabel = '') {
  const key = process.env.OPENAI_API_KEY
  if (!key) return { text: content, usedAi: false }
  const prompt = `Du är en erfaren simtränarassistent och redaktör. En tränare sammanfattar och analyserar en grupp ungdoms- och juniorsimmare efter ett träningspass eller en tävlingsdag. Förbättra tränarens utkast på svenska så att det blir tydligt, nyanserat och användbart, men håll dig mycket nära tränarens egna observationer.

Gör så här:
- Behåll alla konkreta fakta, siffror, observationer och namn som finns i utkastet.
- Tolka tränarens stödord försiktigt och bara när kopplingen är tydlig i utkastet. Använd inte data eller simträningskunskap för att fylla i sådant tränaren inte har skrivit.
- Lägg inte till förbättringsförslag, orsaker eller åtgärder om tränaren inte själv nämner dem eller tydligt ber om dem. Om ett förslag ändå finns i utkastet ska det återges försiktigt, som ett möjligt nästa steg – aldrig som ett krav.
- Prioritera att beskriva vad som faktiskt observerades och vad som fungerade bra. Separera tydligt observationer från eventuella försiktiga tolkningar.
- Använd simspecifika ord korrekt, till exempel insim, huvudserie, fart, tröskel, teknik, starter, vändningar, undervattensarbete och återhämtning.
- Skriv som en professionell men mänsklig tränare, inte som en myndighetsrapport. En kort rubrik följd av 2–5 tydliga stycken eller punktlistor fungerar bra.
- Hitta aldrig på tider, meter, resultat, orsaker, sjukdomar eller individuella egenskaper som inte finns i texten. Dra inga medicinska slutsatser.
- Om underlaget är tunt, skriv hellre “utifrån dagens anteckningar” och håll sammanfattningen kort än att fylla i med antaganden.

Datum: ${noteDate}
Aktivitet: ${activityLabel || 'dagens aktivitet'}
Tränarens utkast:
${String(content).slice(0, 5000)}

Returnera endast JSON med exakt nyckeln text.`
  try {
    const model = process.env.OPENAI_MODEL || 'gpt-4o-mini'
    const result = await fetch('https://api.openai.com/v1/chat/completions', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` }, body: JSON.stringify({ model, temperature: 0.2, max_tokens: 900, response_format: { type: 'json_object' }, messages: [{ role: 'system', content: 'Du returnerar alltid strikt JSON utan markdown. Du är kunnig om simträning men får aldrig hitta på fakta.' }, { role: 'user', content: prompt }] }) })
    if (!result.ok) { await writeAiUsage(request, { feature: 'coach_summary', model, role: 'coach', status: 'failure', error: `HTTP ${result.status}` }); return { text: content, usedAi: false } }
    const payload = await result.json()
    await writeAiUsage(request, { feature: 'coach_summary', model, role: 'coach', response: payload })
    const raw = String(payload.choices?.[0]?.message?.content || '{}')
    const first = raw.indexOf('{'), last = raw.lastIndexOf('}')
    const parsed = JSON.parse(first >= 0 && last > first ? raw.slice(first, last + 1) : raw)
    const text = String(parsed.text || '').trim().slice(0, 5000)
    return { text: text || content, usedAi: Boolean(text) }
  } catch (error) {
    console.warn('Coach note AI fallback:', error.message)
    return { text: content, usedAi: false }
  }
}

export async function transcribeAudio(request, dataUrl, mimeType) {
  const key = process.env.OPENAI_API_KEY
  if (!key) return { error: 'OPENAI_API_KEY saknas.' }
  const encoded = String(dataUrl || '').split(',')[1]
  if (!encoded || encoded.length > 5_500_000) return { error: 'Ljudfilen är för stor. Spela in en kortare sammanfattning.' }
  try {
    const bytes = Buffer.from(encoded, 'base64')
    const model = process.env.OPENAI_TRANSCRIBE_MODEL || 'gpt-4o-mini-transcribe'
    const form = new FormData()
    const audioType = mimeType || 'audio/webm'
    const extension = audioType.includes('mp4') ? 'mp4' : audioType.includes('ogg') ? 'ogg' : audioType.includes('wav') ? 'wav' : 'webm'
    form.append('file', new Blob([bytes], { type: audioType }), `coach-summary.${extension}`)
    form.append('model', model)
    form.append('language', 'sv')
    const result = await fetch('https://api.openai.com/v1/audio/transcriptions', { method: 'POST', headers: { Authorization: `Bearer ${key}` }, body: form })
    if (!result.ok) { await writeAiUsage(request, { feature: 'audio_transcription', model, role: 'coach', status: 'failure', error: `HTTP ${result.status}` }); return { error: 'Transkriberingen kunde inte genomföras.' } }
    const payload = await result.json()
    await writeAiUsage(request, { feature: 'audio_transcription', model, role: 'coach', response: payload })
    return { text: String(payload.text || '').trim() }
  } catch (error) { console.warn('Audio transcription failed:', error.message); return { error: 'Transkriberingen kunde inte läsas.' } }
}

export async function polishWorkoutContent(request, content, title = '', focus = '') {
  const key = process.env.OPENAI_API_KEY
  if (!key) return { text: content, usedAi: false }
  const prompt = 'Du är en erfaren svensk simtränare och redaktör. Förbättra formateringen av följande simträningspass. Behåll exakt alla fakta, meter, tider, intervall, simsätt och instruktioner. Hitta aldrig på eller ta bort träningsinnehåll. Behåll 2x/3x, klamrar, parenteser och indrag. Sätt varje avsnitt på egen rad med en kort rubrik, till exempel ## Insim, ## Ben eller ## Huvudserie. Lägg varje serie på en egen rad och starttiden sist på raden. Sätt > framför separata kommentarer om teknik, RPE eller planerade tidsfönster. Använd vanliga radbrytningar. Returnera endast passtexten.\n\nRubrik: ' + title + '\nInriktning: ' + focus + '\nRåtext:\n' + String(content).slice(0, 5000)
  try {
    const model = process.env.OPENAI_MODEL || 'gpt-4o-mini'
    const result = await fetch('https://api.openai.com/v1/chat/completions', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` }, body: JSON.stringify({ model, temperature: 0.1, max_tokens: 1200, response_format: { type: 'json_object' }, messages: [{ role: 'system', content: 'Returnera alltid strikt JSON med exakt nyckeln text.' }, { role: 'user', content: `${prompt}\n\nReturnera JSON: {"text":"..."}` }] }) })
    if (!result.ok) { await writeAiUsage(request, { feature: 'workout_text_polish', model, role: 'coach', status: 'failure', error: `HTTP ${result.status}` }); return { text: content, usedAi: false } }
    const payload = await result.json()
    await writeAiUsage(request, { feature: 'workout_text_polish', model, role: 'coach', response: payload })
    const raw = String(payload.choices?.[0]?.message?.content || '{}'), first = raw.indexOf('{'), last = raw.lastIndexOf('}')
    const parsed = JSON.parse(first >= 0 && last > first ? raw.slice(first, last + 1) : raw)
    const text = String(parsed.text || '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim().slice(0, 5000)
    return { text: text || content, usedAi: Boolean(text) }
  } catch (error) { console.warn('Workout text AI fallback:', error.message); return { text: content, usedAi: false } }
}

export async function interpretWorkoutAttachment(request, fileData, mimeType, fileName = '') {
  const key = process.env.OPENAI_API_KEY
  if (!key) return { error: 'OPENAI_API_KEY saknas.' }
  if (!/^image\/(png|jpe?g|webp)$/i.test(mimeType)) return { error: 'Bildtolkning stöder PNG, JPG och WebP. För dokument: kopiera texten till huvudserien eller använd Google Drive-importen.' }
  const prompt = `Analysera bilden som ett strukturerat svenskt simträningspass. Bilden kan vara ett kalkylblad där en siffra följt av x (till exempel 2x eller 3x) står i en egen kolumn eller i en sammanslagen cell till vänster om flera rader. Den markeringen gäller hela blocket fram till nästa rubrik eller tomma block, inte bara raden bredvid.

Viktiga tolkningsregler:
- Läs tabellen visuellt från vänster till höger och uppifrån och ned. Första kolumnen kan innehålla blockrubriker som INSIM, BEN, SS, ARM och AVSIM; rubriker som slutar med kolon ska stå på egna rader.
- "Insim 1", "Insim 2" och liknande är alltid rubriker. Siffran efter Insim är en del av rubrikens namn och får aldrig tolkas som 1x/2x. En blockmultiplikator får bara skapas när ett tydligt "2x"/"3x" faktiskt står ensamt i en separat kolumn bredvid ett block, som 2x-markeringen bredvid SS i kalkylbladet.
- Knyt en ensam 2x/3x-markering till alla serier i blocket. Behåll däremot innersta serier som 2x100, 4x25, 1x100 och 8x25 exakt som de står. Blanda aldrig ihop en blockmultiplikator med en serie-multiplikator.
- Skriv blockmultiplikatorn en gång som "2x [" eller "3x [" på en egen indragen rad, följ blockets serier på indragna rader och avsluta med "]". Exempel: "BEN:\n2x [\n  200 fr · F2\n  4x25 F.K.P.R · 15 max–10 löst\n]". Om bilden inte tydligt visar att en markering gäller ett block, gissa inte och lägg inte till den.
- Läs alltid den separata högerkolumnen med starttider. Värden som "st. 3,15", "st. 1,45", "st. 0,45" och "st. 0,30" hör till serien på samma rad även när kolumnen ligger långt från serien eller när en cell är visuellt sammanslagen. Skriv varje starttid sist på rätt serierad, till exempel "200 eget · Fenor · st. 3,15". Flytta inte starttider till note, tappa dem inte och återanvänd inte en tid på en annan rad.
- Bevara ordning, radbrytningar, parenteser, förkortningar, simsätt, instruktioner och eventuella starttider. Duplicera inte rubriker (till exempel flera INSIM) och slå inte ihop olika block.
- Läs endast tävlingsinformation till note om den faktiskt syns i bilden. Läs "Summa" som distanceMeters och "Tid" som durationMinutes när de finns. Använd heltal utan enheter i dessa två fält.
- Välj focus="tavlingsinsim" bara när passet faktiskt är ett insim inför tävling, och focus="tavling" bara när innehållet beskriver själva tävlingen/tävlingsdagen. En notering om "Nästa tävling" gör inte ett vanligt träningspass till ett tävlingspass. Om inriktningen inte framgår, lämna focus tomt.
- Hitta inte på titel, meter, tider eller träningsinnehåll. Om ett värde saknas ska fältet vara tomt.

Returnera strikt JSON med exakt nycklarna title, content, note, distanceMeters, durationMinutes och focus. "content" ska vara ren text (inte markdown-tabell), med rubriker på egna rader och blockstrukturen enligt reglerna ovan. Filnamn: ${fileName}`
  try {
    const model = process.env.OPENAI_WORKOUT_IMAGE_MODEL || process.env.OPENAI_MODEL || 'gpt-4o-mini'
    const result = await fetch('https://api.openai.com/v1/chat/completions', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` }, body: JSON.stringify({ model, temperature: 0, max_tokens: 2200, response_format: { type: 'json_object' }, messages: [{ role: 'system', content: 'Du är en noggrann simtränare och tabelltolkare. Läs layout, sammanslagna celler och indrag som struktur. Returnera alltid strikt JSON med exakt de efterfrågade nycklarna och ändra aldrig träningsfakta.' }, { role: 'user', content: [{ type: 'text', text: prompt }, { type: 'image_url', image_url: { url: fileData, detail: 'high' } }] }] }) })
    if (!result.ok) { await writeAiUsage(request, { feature: 'workout_image_import', model, role: 'coach', status: 'failure', error: `HTTP ${result.status}` }); return { error: 'Bildtolkningen kunde inte genomföras.' } }
    const payload = await result.json()
    await writeAiUsage(request, { feature: 'workout_image_import', model, role: 'coach', response: payload })
    const raw = String(payload.choices?.[0]?.message?.content || '{}'), first = raw.indexOf('{'), last = raw.lastIndexOf('}')
    const parsed = JSON.parse(first >= 0 && last > first ? raw.slice(first, last + 1) : raw)
    const content = String(parsed.content || '').replace(/\r\n?/g, '\n').split('\n').map((line) => line.replace(/[ \t]+$/g, '')).filter((line, index, lines) => line.trim() || (index > 0 && index < lines.length - 1 && lines[index - 1]?.trim())).join('\n').trim().slice(0, 5000)
    return { draft: { title: String(parsed.title || 'Importerat träningspass').slice(0, 80), content, note: String(parsed.note || '').slice(0, 500), distanceMeters: Number.isInteger(parsed.distanceMeters) ? parsed.distanceMeters : '', durationMinutes: Number.isInteger(parsed.durationMinutes) ? parsed.durationMinutes : '', focus: normalizeImportedWorkoutFocus(parsed.focus), targetGroups: ['ungdom_orange', 'ungdom_svart', 'junior'] } }
  } catch (error) { console.warn('Workout image AI fallback:', error.message); return { error: 'Bildtolkningen kunde inte läsas.' } }
}

export function parseWorkoutCsv(csv) {
  const parseCsvLine = (line) => { const cells = []; let value = ''; let quoted = false; for (let index = 0; index < line.length; index += 1) { const char = line[index]; if (char === '"' && line[index + 1] === '"') { value += '"'; index += 1 } else if (char === '"') quoted = !quoted; else if (char === ',' && !quoted) { cells.push(value.trim()); value = '' } else value += char } cells.push(value.trim()); return cells }
  const rows = csv.split(/\r?\n/).filter(Boolean).map(parseCsvLine)
  const valueAt = (row, index) => String(row?.[index] || '').trim()
  const header = rows.find((row) => /^träningspass/i.test(valueAt(row, 0))) || []
  const dateRow = rows.find((row) => /^datum/i.test(valueAt(row, 0))) || []
  const title = `${valueAt(header, 0).replace(/:$/, '')}${valueAt(header, 1) ? ` · ${valueAt(header, 1)}` : ''}`.slice(0, 80) || 'Hämtat träningspass'
  const contentRows = rows.filter((row) => { const first = valueAt(row, 0); const set = valueAt(row, 2); return (set || /^(insim|ben|spec|arm|avsim)/i.test(first)) && !/^träningspass|^datum|^nästa tävling|^summa|^tid/i.test(first) }).map((row) => { const section = valueAt(row, 0); const set = valueAt(row, 2); const details = [valueAt(row, 3), valueAt(row, 5), valueAt(row, 6)].filter(Boolean); if (!set) return section; return `${set}${details.length ? ` · ${details.join(' · ')}` : ''}` }).filter(Boolean)
  const competitionStart = rows.findIndex((row) => row.some((cell) => /nästa tävling/i.test(String(cell))))
  const competitions = competitionStart >= 0 ? rows.slice(competitionStart + 1).map((row) => row.map((cell) => String(cell || '').trim()).filter(Boolean)).filter((cells) => cells.length && !cells.some((cell) => /^(insim|datum|summa|tid)/i.test(cell))).slice(0, 6).map((cells) => cells.join(' · ')).filter((line) => /\d|tävling|swim|race|cup|games/i.test(line)) : []
  const totalRow = rows.find((row) => /^summa/i.test(valueAt(row, 0))) || []
  const timeIndex = rows.findIndex((row) => /^tid/i.test(valueAt(row, 0)))
  return { title, content: contentRows.join('\n').slice(0, 5000), note: `${competitions.length ? `Kommande tävlingar:\n${competitions.join('\n')}\n\n` : ''}Importerat från träningsmall${valueAt(dateRow, 1) ? ` · ${valueAt(dateRow, 1)}` : ''} – kontrollera uppgifterna före publicering.`.slice(0, 500), focus: '', distanceMeters: valueAt(totalRow, 2).replace(/\D/g, ''), durationMinutes: timeIndex >= 0 ? valueAt(rows[timeIndex + 1], 0).replace(/\D/g, '') : '', targetGroups: ['ungdom_orange', 'ungdom_svart', 'junior'] }
}

function formatWorkoutLayout(content) {
  const section = /^(insim|uppvärmning|huvudserie|serie|ben|arm|spec|teknik|fart|avsim|nedvarvning|styrka)\b/i
  let inSection = false
  let lastSection = ''
  return String(content || '').split(/\r?\n/).map((line) => line.replace(/\t/g, '  ').replace(/\s+$/, '')).filter((line) => line.trim()).map((line) => {
    const leading = line.match(/^\s*/)?.[0] || ''
    const clean = line.trim().replace(/^#+\s*/, '').replace(/^[-•]\s*/, '')
    if (section.test(clean) || (/^[^·]{1,42}:$/.test(clean) && !/\d/.test(clean))) {
      const heading = clean.replace(/:$/, '')
      if (heading.toLowerCase() === lastSection) return ''
      lastSection = heading.toLowerCase(); inSection = true; return heading
    }
    return `${leading || (inSection ? '  ' : '')}${clean}`
  }).filter(Boolean).join('\n')
}

export async function improveWorkoutWithAi(request, csv, fallback) {
  const key = process.env.OPENAI_API_KEY
  if (!key) return fallback
  const prompt = `Du är en erfaren simtränare som redigerar ett träningspass från ett svenskt kalkylblad. Avgör själv vilken information som är viktig för att en simmare ska kunna genomföra passet och ta bort resten. Returnera endast giltig JSON utan markdown med exakt dessa nycklar: title (string max 80), content (string max 5000), coachMessage (string max 500, tom om ingen relevant information finns), distanceMeters (heltal eller null), durationMinutes (heltal eller null), focus (en av fart,troskel,syra,f2_frisim,f2_spec,distans,teknik,aterhamtning,kondition_frisim,kondition_special eller tom sträng).\n\nVIKTIGT OM URVAL:\n- Behåll insim/uppvärmning, huvudserie, teknik, ben/arm, avsim och andra delar som behövs för att förstå hela passet.\n- Leta särskilt efter rubriken "Nästa tävling". Om den finns ska du i coachMessage sammanfatta relevanta kommande tävlingar med namn, antal dagar kvar och datum. Skriv exempelvis "Kommande tävlingar:\\nSundsvall Swimgames · 4 dagar kvar · 19/09/2026". Hitta inte på uppgifter.\n- Ta bort tävlingskalendern från content, men använd den i coachMessage.\n- Ta bort datumrubriker, interna kolumnrubriker, tomma celler, summeringsrader och annan administration.\n- Gissa aldrig en serie, starttid, meter, tidsåtgång eller tävlingsuppgift.\n\nVIKTIGT OM ORDNING OCH FORMAT:\n- Behåll exakt källans ordning. Sortera aldrig serier eller starttider.\n- Starttid/startintervall ska alltid ligga på samma rad som serien den hör till.\n- Skriv avsnittsnamn på egen rad, följt av serierna på egna rader. Använd gärna formatet "## Huvudserie".\n- Använd vanlig text och separatorn " · " mellan delar på samma rad. Exempel: "8x50 frisim · fenor · start 1:00".\n- Skriv inte förklarande text utanför själva passet.\n\nKÄLLDATA (CSV):\n${csv.slice(0, 24000)}`
  try {
    const model = process.env.OPENAI_MODEL || 'gpt-4o-mini'
    const enrichedPrompt = `${prompt.replace('fart,troskel', 'fart,sprint,tavlingsinsim,tavling,troskel')}\n\nFocus-regel: sprint används när passets tydliga huvudinriktning är kort maximal eller nära maximal simning med full fart och tillräcklig vila. tavlingsinsim används bara för ett faktiskt insim inför tävling; tavling bara för själva tävlingen/tävlingsdagen. En notering om "Nästa tävling" i ett träningspass ska inte ändra dess focus till tavling eller tavlingsinsim. Lämna focus tomt om underlaget inte räcker.\n\nExtra layoutregler för kalkylblad: "Insim 1" och "Insim 2" är rubriker, aldrig 1x/2x. En blockmultiplikator får bara användas när en separat cell innehåller exakt 2x eller 3x; skriv den en gång som "2x [" på egen rad, lägg blockets serier indragna två blanksteg och avsluta med "]". Behåll serier som 2x100, 4x25 och 8x25 exakt som egna serier. Om ingen separat multiplikator syns, skapa ingen klammer. Tolk 2x/3x och klamrar som blockstruktur, inte som löptext. Behåll även underblock som 2x inne i större block. Om flera celler hör till samma serie ska de ligga på samma rad med " · ". En starttid ska alltid ligga sist på serien den hör till och får aldrig bli en fristående rad. Behåll exakt ordning och skilj större avsnitt tydligt.`
    const result = await fetch('https://api.openai.com/v1/chat/completions', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` }, body: JSON.stringify({ model, temperature: 0, max_tokens: 1400, response_format: { type: 'json_object' }, messages: [{ role: 'system', content: 'Du returnerar alltid strikt JSON. Bevara blockklamrar och indrag i passtexten.' }, { role: 'user', content: enrichedPrompt }] }) })
    if (!result.ok) { await writeAiUsage(request, { feature: 'workout_import', model, role: 'coach', status: 'failure', error: `HTTP ${result.status}` }); return fallback }
    const payload = await result.json()
    await writeAiUsage(request, { feature: 'workout_import', model, role: 'coach', response: payload })
    const parsed = JSON.parse(payload.choices?.[0]?.message?.content || '{}')
    if (!parsed.title || !parsed.content) return fallback
    // Leading spaces carry the block structure (for example 2x [ ... ]).
    // Do not flatten all whitespace before formatting the imported pass.
    const cleanedLines = String(parsed.content).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').split(/\r?\n/).map((line) => line.replace(/[ \t]+$/g, '').replace(/\s*·\s*/g, ' · ').trimEnd()).filter((line) => line.trim())
    const formattedContent = formatWorkoutLayout(cleanedLines.join('\n'))
    const coachMessage = typeof parsed.coachMessage === 'string' && parsed.coachMessage.trim() ? parsed.coachMessage.trim().slice(0, 500) : fallback.note
    return { ...fallback, title: String(parsed.title).slice(0, 80), content: formattedContent.slice(0, 5000), note: coachMessage, distanceMeters: Number.isInteger(parsed.distanceMeters) ? parsed.distanceMeters : fallback.distanceMeters, durationMinutes: Number.isInteger(parsed.durationMinutes) ? parsed.durationMinutes : fallback.durationMinutes, focus: normalizeImportedWorkoutFocus(parsed.focus) }
  } catch (error) {
    console.warn('Workout AI import fallback:', error.message)
    return fallback
  }
}
