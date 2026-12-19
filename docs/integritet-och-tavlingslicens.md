# Simkoll · tävlingslicens och integritet

## Beslut inför användning

Klubben kan börja med en frivillig, manuellt kontrollerad tävlingslicens. Bekräfta först att kopian i Simkoll behövs för tävlingsadministrationen, att kontaktvägen är aktuell och vem som tar bort numret när simmaren slutar tävla. Informera befintliga simmare och vårdnadshavare innan ni fyller i nummer. Nya profiler får information före registrering.

[Sundsvalls Simsällskaps publicerade integritetspolicy](https://www.sundsvalls-ss.se/docs/818/28353/SSS%20Integritetspolicy.pdf) anger föreningen som ansvarig och avtal som grund för bland annat licenshantering och tävlingsdeltagande. Dokumentet är märkt 2018:05. Bekräfta att det är den gällande versionen. För avtalsgrunden måste just den aktuella behandlingen vara nödvändig för avtalet med den berörda personen. Pröva även vem som är avtalspart för barn. Om det räcker att slå upp ett nummer i klubbens befintliga register bör fältet i Simkoll lämnas tomt. Dokumentera en annan tillämplig grund innan användning om avtalsgrunden saknas. Läs [IMY:s vägledning för föreningar](https://www.imy.se/verksamhet/dataskydd/dataskydd-pa-olika-omraden/forening/) och [GDPR, särskilt artiklarna 5, 6, 12–14](https://eur-lex.europa.eu/eli/reg/2016/679/oj?locale=SV).

Genomgången gäller kod, migrationer och publicerad information. Produktionsdata, åtkomstloggar, tecknade avtal, aktiva leverantörsinställningar, eventuella externa samtycken och faktisk gallring har inte inspekterats. Dokumentet är ett beslutsunderlag för föreningen.

## Så fungerar licensen

1. Kör [SQL 174](../supabase/migrations/174_swimmer_competition_licenses.sql) i rätt Supabase-projekt före publicering. Migrationen kan köras igen. Inga licenser fylls i automatiskt. Även den individuella dataexporten behöver den nya tabellen.
2. En huvudtränare eller superadmin med personligt konto går till **Simmare → simmarkortet → Profilinställningar → Tävlingslicens**. Använd ett underlag som klubben har rätt att använda för detta ändamål. Använd aldrig personnummer som ersättning.
3. Markera manuell kontroll först efter jämförelse med rätt simmare. Datumet visar senaste manuella bekräftelse i Simkoll. Giltighet, betald avgift och föreningstillhörighet behöver vid behov kontrolleras hos källan. Redigering nollställer markeringen i formuläret.
4. Simmaren ser sin uppgift i **Min profil → Tävlingslicens** och vänder sig till huvudtränaren för rättelse. Ta bort numret i samma tränarruta när behovet upphör. Förbundets uppgifter påverkas inte.

Numret identifierar en simmare och behandlas därför som en personuppgift. Håll licensen åtskild från hälsosvar. Formatkontrollen i [shared/competition-license.js](../shared/competition-license.js) är lokal. Den accepterar 3–16 tecken A–Z och siffror, med 1–9 siffror. Små bokstäver görs om till versaler, inledande nollor behålls och vanliga svenska personnummerformat avvisas. Unikhetskravet gäller hela denna klubbs databas.

[Servern](../server/competition-license.js) kontrollerar roll och aktiv profil. Simmarens läsning använder sessionskakan. Delad tränarkod och vanliga tränarkonton saknar åtkomst. Den egna tabellen har RLS och saknar klientbehörigheter. Numret ingår i [superadmins enskilda simmarexport](../server/swimmer-data-export.js), även vid periodurval, eftersom det hör till profilen. Det ingår inte i vanliga profillistor, appens klubbbackup, AI-underlag, notiser eller Tempus-synk. Databasleverantörens säkerhetskopior kan omfatta tabellen. Fältet ger ingen åtkomst till Swimify. Manuell inmatning i fritext, filer eller chatt omfattas inte av den här avgränsningen.

## Prioriterade fynd

| Prioritet | Iakttagelse i koden | Åtgärd |
| --- | --- | --- |
| Hög | Smärta, sjukdom och träningshistorik kan avslöja hälsa. [Incheckningar](../api/responses.js) och [tränaröversikten](../server/coach-briefing.js) använder uppgifter på individnivå. | Styrelsen behöver fastställa ändamål, grund enligt artikel 6 och ett tillämpligt undantag enligt artikel 9 för varje behandling av hälsouppgifter. Pausa berörd behandling om stödet saknas. Bedöm även sömn, skadehistorik och slutsatser om återhämtning i sitt sammanhang. |
| Hög | [Tränarens gruppval](../shared/coach-group-filter.js) styr vad som visas. En tränare kan byta grupper. Flera API-anrop ger åtkomst över gruppgränser. | Granska vilka tränare som behöver se individuella hälsosvar, meddelanden och samtalsanteckningar. Inför serverkontroller om uppdragen skiljer sig. Kontrollera aktiva konton och avveckla obehörig åtkomst direkt. |
| Hög | [Profilhanteringen](../api/profiles.js) sparar accepterad villkorsversion och tidpunkt. Aktiveringen styr åtkomst. [AI-status](../supabase/migrations/029_personal_ai_consent.sql) består av ett statusvärde. | Det finns inget verifierat vårdnadshavarintyg i dessa fält. Dokumentera beslut och eventuella samtycken per ändamål. Appen förtydligar detta och loggar framöver ändringar av AI- och assistentstatus utan licensnummer. |
| Hög | Serverns klubbbackup kunde begäras av en tränare trots att bara superadmin såg knappen. Backupen innehåller hela profilrader, inklusive PIN-hashar, och kan innehålla svar och privata meddelanden. | Rättat för export och import på servern. Kontrollera tidigare åtkomst i tillgängliga loggar och hanteringen av nedladdade kopior. Sårbarheten i sig visar inte om någon hämtat data. Överväg att ersätta lokala kopior med en skyddad återställningsrutin. |
| Hög | [Personlig analys](../api/analytics.js), [tränarens simmarassistent](../server/swimmer-assistant.js), [simmarens chatt](../api/workouts.js), [Jump](../server/jump-analysis.js) och textbearbetning har olika villkor. | Kontrollera funktion för funktion. Avstängd personlig analys spärrar inte automatiskt alla AI-vägar. Begränsa fritext, skicka bara nödvändiga uppgifter och pröva video separat. Granska även assistenthistorik på delade enheter och stäng av berörda funktioner tills kraven är uppfyllda. |
| Medel | En incheckning utan profil-id kan fortfarande innehålla igenkännbar fritext. Aktivitet, poäng, passupplåsning och eventuell passregistrering kan vara profilkopplade. | Rättat informationen i valrutan och [integritetsinformationen](../src/privacy-notice.jsx). Undvik identifierande kommentarer och bedöm risken för återidentifiering i små grupper. |
| Medel | [Profilborttagning](../api/profiles.js) kan övergå i arkivering. En avstängd profil kan ha kvar historik. | Bekräftelsen och utfallet är förtydligade. SQL 174 rensar licensen vid arkivering, avslag och fysisk radering. Tillfällig väntestatus behåller den. Hantera övriga register och filer separat. |
| Medel | [Bilder i tränarinfo](../server/coach-info-images.js), videor, exporter och push skapar fler mottagare eller kopior. [Tränardigesten](../server/coach-digest.js) använder en neutral notis. | Kontrollera mottagargrupp, rätt att dela bilder och tävlingslistor samt skyddade identiteter. Undvik uppgifter om hälsa på låsskärm. Nedladdade bilder måste hanteras även utanför appen. |

### Barn, AI och medgivanden

Barn ska få begriplig information. Om en onlinetjänst erbjuds direkt till barn i Sverige och behandlingen grundas på samtycke gäller som huvudregel vårdnadshavares samtycke för barn under 13 år. Trettonårsdagen är ingen allmän gräns för alla behandlingar. Kontrollera mognad, frivillighet och hur vårdnadshavaren verifieras. Simkolls nuvarande information om vårdnadshavares godkännande för AI under 18 år är en särskild klubbrutin som behöver förankras. Se [IMY om barn](https://www.imy.se/verksamhet/dataskydd/det-har-galler-enligt-gdpr/introduktion-till-gdpr/personuppgifter/personuppgifter-om-barn/) och [IMY om känsliga personuppgifter](https://www.imy.se/verksamhet/dataskydd/det-har-galler-enligt-gdpr/introduktion-till-gdpr/personuppgifter/kansliga-personuppgifter/).

Om klubben använder uttryckligt samtycke för hälsouppgifter behöver det vara specifikt och frivilligt. Erbjud ett likvärdigt sätt att delta utan att lämna hälsosvar. Skilj incheckning, personlig AI-analys och bild- eller videodelning åt. Dokumentera i ett behörighetsstyrt register vem som valde vad, när, vilken information som visades, eventuell kontroll av företrädare och hur återkallelse hanterats. Spara inte fler identitetsuppgifter än nödvändigt. Ge en enkel väg att ångra valet och stoppa berörd framtida behandling. Gör ingen automatisk omtolkning av äldre villkorsgodkännanden.

### Gallring och rättigheter

- **Vid varje avslutat tävlingsuppdrag** granskar huvudtränaren behovet av licensfältet även för simmare som fortsätter träna. När en licens tas bort ska den inte återinföras från en gammal kopia.
- **Inför varje termin** går utsedd ansvarig igenom inaktiva konton, väntande ansökningar, behörigheter, integrationer, samtycken och kopior. Detta är ett förslag på kontrollintervall.
- **Besluta om frister per uppgiftskategori** för hälsa, dagbok, resultat, filmer, chatt, AI- och säkerhetsloggar, sessionsuppgifter, exporter och säkerhetskopior. Dokumentera startpunkt, undantag, ansvarig och kontroll av utförd radering. [Schemat i Vercel](../vercel.json) visar ingen generell gallring. Kontrollera separat scheman i Supabase. Ingen generell tidsstyrd radering har införts här.
- **Vid begäran** verifierar klubben identiteten proportionerligt. Superadmin hämtar simmarens export, granskar eventuella uppgifter om andra och kompletterar med relevanta filer, leverantörsuppgifter och ändamål. Svara säkert, normalt inom en månad. Dokumentera vad som rättats, lämnats ut, raderats eller behöver behållas och varför. Se GDPR artiklarna 12 och 15–21.

### Kontroll utan att visa enskilda uppgifter

Efter SQL 174 kan databasansvarig göra följande kontroll. Den visar bara antal. En äldre kontroll är en signal att granska behovet tillsammans med huvudtränaren. Frågan ändrar ingenting.

```sql
select
  count(*) as registrerade,
  count(*) filter (where l.verified_at is null) as saknar_manuell_kontroll,
  count(*) filter (where l.verified_at < now() - interval '1 year') as kontroll_aldre_an_ett_ar,
  count(*) filter (where p.approval_status = 'pending') as tillfalligt_pausade,
  count(*) filter (where not p.active or p.approval_status = 'rejected') as ska_vara_noll
from public.swimmer_competition_licenses l
join public.profiles p on p.id = l.profile_id;
```

### Drift och ansvar

Styrelsen bör utse en ansvarig för behandlingsregistret och bedöma behovet av konsekvensbedömning före fortsatt eller utökad riskfylld behandling. Barn, uppföljning av hälsa över tid och AI motiverar särskild granskning. Vid sannolik hög risk krävs en konsekvensbedömning. Bekräfta ansvarsfördelning, biträdesavtal, underbiträden, driftsregioner, lagring och eventuella överföringar utanför EES för webbdrift, Supabase, OpenAI, push och aktiva integrationer. Uppdatera informationen med beslutade grunder, mottagare, skyddsåtgärder och frister. Kontrollera åtgärder för incidenter. Bedöm anmälningsplikt direkt vid misstänkt läcka och dokumentera bedömningen. Se [GDPR artiklarna 28, 30, 32–35 och 44–49](https://eur-lex.europa.eu/eli/reg/2016/679/oj?locale=SV).

### Kort information att lämna till tävlingssimmare

> Klubben kan lägga in ditt tävlingslicensnummer i Simkoll för att identifiera dig vid tävlingar. Du hittar det under Min profil. Huvudtränare och superadmin kan kontrollera, ändra och ta bort numret. Simkoll fungerar även utan licensnummer. Kontakta din huvudtränare om något är fel eller mejla info@sundsvalls-ss.se för frågor om dina uppgifter. Skicka inga personnummer eller hälsouppgifter i mejlet.
