# Banfördelning klubbar

Kör `supabase/migrations/133_lane_usage.sql` före publicering. Funktionen är
avstängd från början. Superadmin öppnar **Inställningar → Banfördelning**,
anger kortets namn och 1–5 klubbar/grupper och aktiverar kortet. Sundsvall och
Njurunda är förifyllda namn, inte automatiskt importerade klubbar.

Kortet ligger direkt under **Närvaro under simpass** på tränarens Idag-sida.
Personligt inloggade aktiva tränare, huvudtränare och superadmin får registrera
och läsa. Delad tränarkod och simmarinloggning ger ingen åtkomst. Servern
kontrollerar både sessionsversionen och det aktuella kontots status/roll.
Endast superadmin kan spara konfigurationen; det kontrolleras även i SQL.

En observation har datum, klockslag, valfri plats och 1–5 valda klubbar/grupper.
Varje vald grupp får 1–8 banor och 0–500 simmare. Grupperna sparas tillsammans
i en transaktion. Antal banor summeras inte med någon påhittad bassänggräns:
olika bassänger kan förekomma. Mätningen är en observation, inte individuell
närvaro; inga träningspass, mängder, dagboksrader eller poäng ändras.

Varje mätning visar simmare/bana för varje klubb. Statistik hämtas separat
när kortet öppnas, för 30, 90 eller 365 dagar till det valda översiktsdatumet.
Periodens/dagens kvot är **summan av observerade simmare / summan av
observerade banor**. Antal observationer visas. Upprepade observationer av
samma simmare är inte unika personer; saknade dagar är inte nollvärden.
Daglig fördelning och ursprungliga mätningar med namn, tid och plats finns kvar.
Hämtning pagineras; över 10 000 observationer kräver kortare period, utan att
visa en tyst kapad totalsumma.

Namn sparas som ögonblicksbilder på observationerna. En ändrad benämning
behåller gruppens id/statistikserie men skriver inte om historiska namn.
En borttagen grupp behåller sin historik; nytillagda grupper får nya id:n.
Konfigurationen låses/versionskontrolleras vid sparande så att ändringar i
andra flikar inte tyst skriver över varandra. Ett stabilt mät-id skyddar
återförsök/dubbelklick från att skapa extra observationer.

Inställningsändringar och sparade observationer auditloggas med tränarkontots
id och, för observationer, mätningens id. RLS och RPC:er med serverbehörighet
skyddar tabellerna.

Rapporterna visar sparade mätuppgifter. Servern avvisar bildanrop från äldre
klienter. Historiska bildfiler ligger i den privata lagringen
`lane-usage-evidence`.

## Kontroller

`tests/lane-usage*.test.mjs` täcker validering, viktade kvoter, åtkomst,
avvisade bildanrop, återförsök och SQL-skydd. SQL-testet använder PGlite när
`SIMKOLL_PGLITE_MODULE` är satt. `lane-usage-qa.html` är en lokal testvy utan
serveranrop. `?width=320` / `?width=390` visar mobilbredder.
