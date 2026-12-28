# Utvärdering av Simkoll

Styrelsen behöver kunna väga simmarnas upplevda nytta, tränarnas arbetsinsats och eventuella nackdelar mot kostnaden för nästa termin. Det här är en lokal pilot. Frågorna och riktmärkena är klubbens egna. Gör inga påståenden om orsakssamband eller effekter på tävlingstider.

## Installation och förhandsvisning

- Utan [SQL 208](../supabase/migrations/208_simkoll_evaluation.sql) är insamlingen stängd. Migreringen installerar tabeller och en funktion och öppnar ingen enkät. Den kan köras igen utan att nollställa en befintlig insamling.
- Lägg sedan till [SQL 209](../supabase/migrations/209_simkoll_evaluation_invitations.sql) för testutskick, valda mottagare, egna formuleringar och radering. Installationen skickar inga inbjudningar. Om en omgång redan pågår ligger den kvar.
- Kör [SQL 211](../supabase/migrations/211_evaluation_module_and_session_reminders.sql) efter SQL 210. **Inställningar → Moduler → Utvärdering av Simkoll** är avstängd från början. Välj tillåtna simgrupper eller hela klubben. Enkäten förblir stängd tills du bekräftar ett skarpt utskick. Tränare väljs separat. Stäng en pågående insamling innan du ändrar modulens urval. En ändring tar bort testkort och behåller rapportarkivet.
- Kör [SQL 212](../supabase/migrations/212_evaluation_scope_change.sql) efter 211. När du ändrar modulens urval rensas bara aktiva testkort. Själva installationen ändrar inga inställningar, utskick eller rapporter.
- I tränarmenyn väljer en superadmin **Utvärdering av Simkoll**. När modulen är avstängd heter samma val **Utvärdering · rapportarkiv**. Arkivet visar rapporter från stängda enkätomgångar. Testutskick skapar ingen rapport.
- Prova formulären med 2–3 ungdomar och en tränare via förhandsvisningen. Kontrollera hur de tolkar frågorna och hur lång tid de behöver. Inget skickas när de testar. Exempelrapporten är helt fiktiv.
- Stäm av testperiod, deltagarantal, riktmärken och vem som ansvarar för kommentarer innan ni öppnar. Beskriv hur ni avser att använda och radera fritext. Bestäm en separat kontaktväg för den som behöver personlig hjälp.

## Testa i simmarvyn

1. Välj **Skicka test**. Markera 1–3 simmare i de tillåtna grupperna. Ett testkonto eller din egen kopplade simmarprofil fungerar också.
2. Ange ett namn som deltagarna får se. Under **Granska och rätta frågor** kan du rätta de två rollernas texter var för sig. Behåll betydelse, skalor och riktning, särskilt på fråga 18 om press. Följdfrågor, svarsalternativ och beräkningar är fasta. Förhandsgranska varje version.
3. Välj **Granska utskick**, kontrollera namnen och bekräfta testet. Namn och frågor sparas som ditt senaste utkast. Du kan också spara utkastet utan att skicka. Datum och mottagare ingår inte i utkastet.
4. Öppna simmarvyn på ett valt konto. Kortet **Viktig notis · Testutskick** ligger på startsidan. Prova **Skicka testsvar** och **Gör om testet**. Testsvar stannar i webbläsarens minne. Testkortet gäller i sju kalenderdagar inklusive utskicksdagen. Välj **Radera testutskick** och bekräfta för att ta bort korten innan du skickar en ny omgång. Testet ger ingen rapport.

## Bjud in via Simkoll

1. Välj **Välj mottagare**. Du kan använda standardfrågorna, ditt senaste utkast eller frågorna från en tidigare omgång. Ange testperiod och sista svarsdag. Ha högst en skarp insamling öppen åt gången.
2. Välj **Välj alla simmare**, markera en eller flera gruppknappar eller sök på namn. **Välj alla som visas** gäller bara den filtrerade listan. Tidigare val i andra grupper ligger kvar. Du kan även välja tränare separat. Testprofiler och tränarkopplade simmarprofiler är undantagna från skarpa simmarutskick. Enbart simmare, enbart tränare eller båda går bra. Varje vald roll kräver minst fem simmare respektive tre tränare.
3. Välj vid behov att ta med samlad användning för de inbjudna simmarna. Kontrollera alla valda namn under **Granska utskick**. Först efter bekräftelse och **Öppna och bjud in** startar insamlingen. Frågetexterna sparas med omgången.
4. Bara valda konton får ett kort märkt **Viktig notis** i simmarens eller tränarens startvy. Kortet visas tills svaret har skickats eller enkäten stängs. Inga mejl eller pushnotiser skickas. Svarsfrekvensen bygger på antalet inbjudna per roll. Du ser antalet svar per roll och kan inte se vem som har svarat.
5. Vid en felaktig fråga, stäng omgången och välj **Gör om utvärderingen**. Kontrollera vilka tidigare mottagare som fortfarande är valbara. Rätta frågan och skicka efter ny granskning. Du kan också ändra perioden eller avmarkera alla tidigare mottagare och välja en annan grupp. Varje ny omgång börjar utan svar. Svara på nytt även om du deltog förra gången.
6. Välj en stängd omgång under **Omgångar och rapporter** för att läsa eller skriva ut den. **Radera omgång** kräver att du skriver rätt omgångsnummer med # och bekräftar raderingen. Rapport, fritext, sammanräknade svar, bedömning, mottagarlista och omgångens statistikkopia tas då bort permanent. Andra omgångar, utkast, eventuella exporter och träningsloggar påverkas inte. Ett enskilt svar kan inte letas upp efter person.

Enkäten stänger automatiskt vid slutet av sista svarsdagen i svensk tid. Superadmin kan stänga tidigare med bekräftelse. Deltagandet är frivilligt och ger inga poäng.

## Frågor, beräkningar och underlag

[Frågebanken](../shared/evaluation.js) är versionsbunden. Behåll version 1 och dess svarsalternativ i samma ordning för historiska rapporter. I ett framtida byte av formulär ska visning och validering använda omgångens version.

| Frågor | Vad de visar |
| --- | --- |
| 1–3 | Frekvens senaste två veckorna, använda funktioner under testperioden och hinder |
| 4, 6, 7 | Hur lätt det var att använda tjänsten, hitta och rapportera eller följa upp |
| 5 | Om funktionerna räcker |
| 8–11 | Träningsförståelse hos simmare och tränarstöd hos tränare |
| 12–13 | Kommunikation och hur återkopplingen märks |
| 14–16 | Motivation och eget ansvar för simmare. Delaktighet och mål samt separat administration för tränare |
| 17 och 18 | Trygghet och, separat, upplevd press |
| 19–20 | Vilja att använda Simkoll nästa termin och högst tre prioriterade funktioner |
| 21–23 | Valfri fritext om styrkor, förändringar och det som saknas |

Fråga 1 och 19 behövs för att skicka. Den som aldrig provat får 1, 3, 19, 22 och 23. På frågor med flera val är basen antalet som besvarade frågan. Frågebilagan redovisar varje fördelning med antal och procent, inklusive ”Vet inte”. Varje områdesmedel är medelvärdet av frågornas medel på 1–5. Hoppade svar och ”Vet inte” ingår inte. Om en fråga har färre än fem bedömningar från simmare eller tre från tränare visas varken den frågan eller det berörda områdesmedlet för rollen.

Riktmärken för diskussion är minst 80 % deltagande och minst 80 % för ”Förmodligen” eller ”Absolut” om nästa termin. Användarvänlighet, träningsnytta och trygghet har riktmärket 4 av 5. Jämförelsen görs före avrundning. För 34 inbjudna simmare behövs minst 28 svar för 80 %. Tre av fyra tränare är 75 %. Läs deras antal först. Följ upp press även om övriga mål nås.

Om användningsstatistik valts sparas en separat summering av alla inbjudna simmarkonton vid öppning. Testprofiler och tränarkopplade profiler räknas bort. Minst fem profiler krävs. Aktivitet avser minst en dag i `profile_daily_activity`. Planering avser minst ett planerat pass i `planned_training_sessions`. Efterrapporter räknar poster i `responses` efter träning, utom tävlingsrapporter. Antalet kan skilja sig från antalet genomförda pass. Vid minst 28 dagars test jämförs även aktiva under de första och sista 14 dagarna. Gruppbyten, borttagna profiler och ofullständig historik kan påverka siffrorna.

## Integritet och styrelsebeslut

Vid inbjudan i appen identifieras mottagaren från den inloggade sessionen. En separat mottagarlista med konto-id och roll sparas för att kunna bjuda in samma deltagare igen. Den saknar svarsstatus. En tillfällig nyckel ger varje inbjuden en egen engångskod medan omgången är öppen. Nyckeln rensas när omgången stängs manuellt eller vid nästa administratörsöversikt efter sista svarsdag. Låt deltagarna veta att webbappen kontrollerar rätten att svara.

**Svara anonymt** är förvalt. Då skickas svaren utan inloggningsuppgifter. Behörigheten kontrolleras med en engångsnyckel som aldrig visas för deltagaren. Val räknas ihop och kommentarer lagras var för sig. Inga kompletta svarsformulär sparas. Om deltagaren själv väljer att visa sitt namn vid kommentarer verifierar servern den inloggade sessionen och sparar profilnamnet med fritexten. Namnet går enbart till superadmin efter stängning och följer med vid radering av fritext. Det ingår aldrig i styrelserapporten.

Lova inte full anonymitet. Små svarsgrupper, detaljer i text och tekniska driftloggar kan göra det möjligt att känna igen någon. Undvik att logga anropskroppar. Superadmin kan efter stängning läsa separat fritext om minst fem simmare respektive tre tränare har svarat totalt. Det gäller även om bara en i rollen skrev en kommentar. Sammanfatta teman med egna ord utan namn, citat eller identifierande exempel. Radera sedan fritexten för omgången via **Radera fritext**. Den åtgärden påverkar inte statistiken.

Under **Komplettera styrelseunderlaget** kan ni sammanfatta styrkor, hinder, kostnad, arbetstid, alternativ, åtgärdsansvarig och uppföljning. Håll isär resultat och klubbens bedömning. Utskriften tar med sparade teman. Råkommentarer och osparade anteckningar ingår inte. Lägg till frågebilagan vid behov.

Rekrytera 4–6 frivilliga till samtal separat, med olika användningsvanor. Fråga vad de gjorde annorlunda, när återkopplingen märktes och vad som kändes krävande. Återkoppla beslutet till båda grupperna. Upprepa samma frågor om ett halvår och jämför gruppernas sammanlagda svar över tid. Enskilda deltagare följs inte mellan mätningarna.

## Metodstöd

- [AAPOR om enkätmetod](https://aapor.org/standards-and-ethics/best-practices/) ger stöd för förtest och redovisning av bortfall. [NCCIH om pilotstudier](https://www.nccih.nih.gov/grants/pilot-studies-common-uses-and-misuses) beskriver vad en pilot kan säga om genomförbarhet.
- [Davis om användaracceptans](https://doi.org/10.2307/249008) och [Lewis med flera om UMUX-LITE](https://iihm.imag.fr/coutrix/ens/M2-MoSIG-HiL/1stAssignment/UsabilityQuestionnaire/2470654.2481287.pdf) inspirerar frågorna om nytta och enkelhet. Enkäten ger inget validerat SUS- eller UMUX-värde.
- [Zimmerman om självreglerat lärande](https://leiderschapsdomeinen.nl/wp-content/uploads/2016/12/Zimmerman-B.-2002-Becoming-Self-Regulated-Learner.pdf) och [Self-Determination Theory](https://selfdeterminationtheory.org/topics/application-basic-psychological-needs/) inspirerar frågor om reflektion och delaktighet.
- [More than metrics](https://pubmed.ncbi.nlm.nih.gov/38493350/) beskriver ett samband mellan återkoppling och följsamhet i en annan idrottskontext. Därför prövar vi frågan lokalt, utan att förutsätta att samma samband gäller här.
