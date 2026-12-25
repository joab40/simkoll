# Prestandaplan för Simkoll

## Första paketet

- [x] **Flight Record för hela gruppen.** Samordna likadana databasläsningar per källa för de simmare som ingår i samma anrop. Beräkna sedan linjen med respektive simmares inställningar och underlag. Vid läsfel eller för stort underlag kan varje simmare hämtas separat.
- [x] **Färre omladdningar i simmarvyn.** Återanvänd tävlingskalendern i två minuter och spelkatalogen i fem minuter inom den aktiva sessionen. Låt varje kort laddas oberoende och uppdatera träningsöversikten och poängen efter relevanta ändringar.
- [ ] **Mät i produktion.** Jämför Flight Record för hela gruppen vid 28 och 90 dagar, gruppens utveckling vid 90 dagar och simmarens första sidöppning på iPhone. Följ tiden till användbar vy, API-tider (p50 och p95), antalet anrop och överförd datamängd. Testa även veckobyten och återgång till appen.

## Fortsättning i prioritetsordning

1. **Snabbare 90-dagarsvyer.** Träningsdagboken visar grafen, periodjämförelsen och den sökbara historiken från en lättare första hämtning. Passinstruktioner och detaljerade loggar hämtas för den dag vars registrering öppnas. Gruppens utveckling hämtar sidorna med incheckningar parallellt för vald period och jämförelseperiod.
2. **Mindre startpaket.** Tränarvyn, passbyggaren, flera simmarvyer och spelen laddas vid behov. Se mätningarna nedan för hela startpaketet inklusive delade filer.
3. **Träffsäkra index.** Rangordna frågor efter total tid och anropsfrekvens. Undersök `responses (profile_id, activity_date, created_at)` och `planned_training_sessions (profile_id, planned_date)`. Kontrollera befintliga index och jämför frågeplanerna med representativa läsningar före och efter en ändring. [Supabase Query Performance](https://supabase.com/docs/guides/database/extensions/pg_stat_statements) · [PostgreSQL EXPLAIN](https://www.postgresql.org/docs/current/using-explain.html)
4. **Stabilare mobillayout.** Reservera plats för kort och bilder under laddningen. Behåll redan visat innehåll när samma vy uppdateras. Följ LCP, CLS och INP för mobiltrafiken. [Vercel Speed Insights](https://vercel.com/docs/speed-insights/metrics)

Om långa gruppperioder fortfarande tar tid efter mätning och batchläsning, undersök förberäknade dagsvärden som kan räknas om när en registrering korrigeras.

## Hälsokontroll och uppstart

Kör `npm run check` i projektroten för att köra testerna och därefter bygga och mäta appen i minnet. Befintlig `dist/` lämnas orörd.

- `npm test` kör testsviten. För att även köra SQL-testerna behövs PGlite enligt nedan.
- `npm run health` visar storleken på JavaScript och CSS vid start, kodmängden per katalog och de åtta största källfilerna utanför testerna. Raderna inkluderar kommentarer och tomrader.
- `npm run --silent health -- --json` ger samma underlag med en lista över startfilerna för jämförelser mellan versioner.

Hälsokontrollen följer statiska importer från `index.html` i Vites manifest. Den räknar varje fil en gång och komprimerar varje fil separat med gzip. Kontrollen ger fel om bygget misslyckas, om en referens saknas i manifestet eller om tränarvyn, passredigeraren, de äldre minispelen, simmarprofilen, FAQ-innehållet, Swim Legends-karriären eller Three.js börjar följa med direkt vid start.

### Jämförelse med 304a224

| Lokalt produktionsbygge | Före | Efter | Minskning |
| --- | ---: | ---: | ---: |
| JavaScript vid start | 449,5 kB | 210,7 kB | 53 % |
| CSS vid start | 111,9 kB | 85,8 kB | 23 % |
| Totalt vid start | 561,4 kB | 296,5 kB | 47 % |
| Simmarens startsida med återställd session | 590,3 kB | 325,4 kB | 45 % |
| Tränarens startsida med återställd session | 567,7 kB | 347,6 kB | 39 % |

De två sista raderna bygger på lokala Chrome-körningar med fiktiva API-svar. De inkluderar alla JS- och CSS-filer som hämtats efter 1,5 sekunder, även förladdning av tränarmeddelanden. Mätningen avser komprimerad kod. Bilder, API-svar och faktisk väntetid på en telefon behöver följas upp separat i drift.

Vite varnar fortfarande för två enskilda JavaScript-filer över 500 kB efter minifiering. Huvudfilen är cirka 661 kB och Three.js är cirka 743 kB. Three.js hämtas först när det behövs. Behåll varningen och följ särskilt hur snabbt första besöket i en ny vy fungerar på mobil.

### Kodstruktur och kontroll av funktion

- `src/main.jsx` hanterar appens start, session och navigering. Tränarsidorna samlas i `src/coach-view.jsx`. Närvarokortet ingår direkt i tränarens startsida. Passbyggaren, statistik, profil och planering har egna moduler.
- `api/workouts.js` behåller API-ingången. Passdata, import, veckoplanering, SportAdmin och assistenten ligger i separata moduler under `server/`.
- Tempus-resultaten grupperas en gång per simmare, gren och bassäng. Varje grupp behåller de 20 senaste resultaten i samma visningsordning som tidigare. I ett lokalt jämförelsetest med 5 000 syntetiska resultat gav båda versionerna samma utdata. Medianen för själva urvalet över fem körningar gick från 348 till 2 ms.
- Vid en ny uppdelning bör man jämföra inloggning, återställd session, profilstatistik, planering, tävlingsresultat, passredigering, spel och utloggning i båda rollerna. Vänta tills vyerna har laddats innan skärmbilder jämförs.

### Fullständig körning med SQL-tester

Utan de valfria modulsökvägarna hoppar testsviten över databastesterna. Följande körning använder en isolerad installation av PGlite och kräver ingen anslutning till klubbens databas.

```sh
testdir=$(mktemp -d)
npm install --prefix "$testdir" --no-audit --no-fund @electric-sql/pglite@0.5.14
dbmodule="$testdir/node_modules/@electric-sql/pglite/dist/index.js"
SIMKOLL_PGLITE_MODULE="$dbmodule" \
SIMKOLL_SQL_TEST_MODULE="$dbmodule" \
SIMKOLL_TEST_PGLITE_MODULE="$dbmodule" \
npm run check
```
