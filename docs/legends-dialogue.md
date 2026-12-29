# Swim Legends · Snacka

## För tränare

Öppna **Swim Legends → Balansstudion → Repliker**. Välj en spelhändelse och en av de två varianterna. Titta på samtalet i förhandsvisningen. Repliker för kittling, flex, mellanmål, återbesök och coachpass kan också visas utan tränarens svar på avatarkortet. Se till att avatarens replik fungerar på egen hand.

- Tränare med tillgång till Swim Legends kan skriva repliker och spara utkast.
- Huvudtränare och superadmin kan även välja **Skapa AI-förslag**. Välj ett förslag eller använd båda varianterna. Förslagen går att redigera.
- Kontrollera alla ändrade repliker. Undvik namn, privata uppgifter, prestationspress, verkliga hälsoråd och löften om resultat. Kryssa i att du granskat texterna och välj **Publicera**.
- För att ta bort samtalen, avmarkera **Visa samtal och reaktionstexter i spelet** och publicera ändringen. Det påverkar inte avatarens animationer eller träningsknappar. Du kan hämta en tidigare version via **Historik** och publicera den igen.

Publicering gäller hela klubben. Spelare får den nya versionen när kortet hämtas igen eller spelet öppnas på nytt. Grundrepliker ingår från början.

## För simmare

Öppna **Snacka** på avatarkortet eller gå till **Min tränare** i spelet. Du kan få pepp, fråga om ditt mål och öva på starter och vändningar gratis. Prognosen gäller träning med spelenergi. Gratisövningar ger inga Gainz eller XP. På kortet kan du ge avataren samma dagliga äpple som med Feed.

## Testa fri chatt med ditt eget simmarkonto

1. Kör [SQL 215](../supabase/migrations/215_swim_legends_private_pilots.sql) efter 214. Den ger stöd för delning mellan grupper och lagrar testinställningar separat. Fri chatt, Simhäng och automatiska avatarsamtal är avstängda från början.
2. Kontrollera att din simmarprofil är kopplad till ditt aktiva superadminkonto, får använda Simkoll-assistenten och ingår i betatestet för Swim Legends. Om det finns flera aktiva superadmin behöver servern välja testägare med `SIMKOLL_LEGENDS_CHAT_COACH_ID` innan du aktiverar testet första gången. Använd tränarkontots id.
3. I tränarvyn väljer du **Inställningar → Moduler → Swim Legends → Hantera → Intelligent avatar**. Testet knyts till den ursprungliga profilen och tränarkontot. Det fungerar även vid direktinloggning som simmare.
4. Öppna avatarkortet på nytt. Välj **Snacka → Fri chatt** och välj vem som ska svara. Grundreplikerna räcker. Om samtalen stängts av i Balansstudion måste de först slås på igen.

Varje fråga ger högst ett AI-anrop även när båda svarar. Gränsen är 400 tecken och åtta AI-anrop per minut. OpenAI får frågan, upp till fyra tidigare AI-utbyten och kort information om spelmålet. När avataren svarar med AI får den också sparade avatarfakta och teknikmoment utan kompisnamn. Undvik privata uppgifter. Simkoll sparar ingen fri chatthistorik. Stäng chatten, byt till snabbsvar eller rensa för att börja om.

**Avataren** kan ställa en frivillig fråga när du öppnar chatten, högst en gång om dagen per webbläsare och spelkarriär. Välj **Fråga mig något** för en ny fråga när det finns fler saker att lära ut. Prova att skriva ”Din favoritmat är tacos”. Du får granska och ändra förslaget innan du väljer **Kom ihåg** eller **Bara nu**.

Under **Mitt minne → Om mig** kan du ändra eller ta bort favoritmat, hobby, trick och hejarop. **Glöm privata minnen** tömmer dessa fyra fält. Delade favoriter styrs separat. När du stänger av testet finns minnena kvar. När kopplingen till tränarkontot tas bort eller spelaren raderas försvinner minnena.

Fråga ”Vem lärde dig bröstbenspark?” eller öppna **Mitt minne → Kompisar**. Här syns gemensamma tekniktips, aktuella möten i Klubbrummet och räknade möten i Simhäng så länge ni får se varandra i testet. **Teknik** visar även inlärda moment när kompisens namn har dolts eller bonuspassen är slut. Avatarens egna frågor, sparandet och svar märkta **Spelsvar** kostar inga AI-tokens.

## Spela tillsammans i klubben

- För olika träningsgrupper kan du välja **Enskilda simmare** i betatestet. Båda ska ha tillgång till modulen och gå med i Klubbrummet. I standardläget väljer varje simmare **Alla simmare → Min synlighet i klubben → Visa min avatar för andra träningsgrupper → Spara synlighet**. När båda gjort det kan de mötas på kartan, synas på klubbfotot och bilda lag. Att dela spel-PB över gruppgränsen är ett eget val. I standardläget gäller utmaningar med inbjudan och vinkningar den egna gruppen.
- Välj **Blanda träningsgrupper** i Lagbyggaren eller Lagkappsserien. Spelare som delar sin avatar med andra grupper och deltagare i det gemensamma betatestet kan ingå i ett blandat lag. Värdgruppen har resultatlistan. En simmare kan ingå i en publicerad veckolagkapp per vecka.
- **Simhäng** är ett manuellt minispel för två klubbkompisar. Spelarna väljer bland färdiga svar. Ett fast par kan du välja under **Swim Legends → Inställningar → Simhäng**. Efter tre möten som båda valt att minnas lär sig avatarerna varandras segergest. Simhäng använder inga tokens.
- **Swim Legends → Inställningar → AI och tokens · Klubbrummet** är ett separat test för 2–12 utvalda spelare. För ett livesamtal väljer varje deltagare **Klubbrummet → Alla simmare → Låt min avatar snacka** för besöket. Matchning sker när båda är med och har vyn synlig. En spelare kan avsluta när som helst. Avbruten närvaro löper ut efter högst 35 sekunder utan kontakt.

### Tränarstyrt betatest

Öppna **Fler → Swim Legends → Inställningar → AI och tokens · Klubbrummet** som superadmin. Välj 2–12 deltagare som redan är med i Klubbrummet. Under **Tränarstyrt betatest** styr du gemensamt spel och automatiska samtal separat. Båda är av från början.

- Kör [SQL 216](../supabase/migrations/216_swim_legends_beta_together.sql) efter 215 och därefter [SQL 217](../supabase/migrations/217_swim_legends_technique_memory.sql). Den senare utökar gemensamt spel från tre till tolv deltagare och aktiverar teknikminnet. Nuvarande deltagare och budget ligger kvar.
- Välj **Enskilda simmare** som betamålgrupp. Markera spelare under **AI och tokens** eller tryck **Välj alla betatestare** för att markera alla som redan har en avatar i Klubbrummet. Slå på **Spela tillsammans över gruppgränserna** och spara. När fler spelare går med väljer du dem separat.
- Spelarna kan välja varandra på kartan, i Klubbrummet och övningslagkappen. De kan vinka, spela Simhäng parvis, se varandras spel-PB, duellera och skicka utmaningar i spelet. Teknikjakten räknar även stjärnor från betakompisar i andra grupper. Klubbnyheter, spelrekord och AQUA-toppen visar deras tävlingsresultat. Träningsdagböcker, verkliga simtider och grupptillhörighet i Simkoll ligger kvar som tidigare.
- Vid KM väljer tränaren grupperna som ska delta. Lagbyggaren och Lagkappsserien kan blanda spelare från grupperna. Ett officiellt lag behöver fyra olika simmare. I övningslagkappen kan en övningssimmare fylla en ledig sträcka.
- Simhäng kostar inga tokens och varje par har egna möten. Simmarna kan välja varandra direkt och lämna mötet när de vill. När du tar bort en deltagare eller stänger av gemensamt spel försvinner berörda betautmaningar och framsteg i Simhäng.

- **Visa testgruppen för varandra över gruppgränserna** låter deltagarna se varandras avatar, smeknamn, nivå och grupp på kartan och i Klubbrummet. De kan välja varandra i övningslagkapp och i Simhäng när det är aktiverat. Den vanliga klubbdelningen, tävlingslagen, träningsresultaten och spel-PB påverkas inte.
- **Automatiska avatarsamtal utan godkännande i spelet** låter deltagarnas avatarer prata utan att någon behöver logga in eller godkänna ett sjudagarsbesök. De måste kunna se varandra. Välj båda reglagen för ett avgränsat test över gruppgränserna. Spelaren kan pausa och återuppta samtalen under **Klubbrummet → Alla simmare → Häng när jag är borta**. En paus gäller även om tränaren ändrar budgeten.

Spara med **Aktivera för valda avatarer** eller **Spara ändringar**. Välj **Starta ett samtal nu** för att prova direkt. Att bara spara inställningarna kostar inga tokens. Konton som stängt av AI, eller som saknar tillgång till spelet, kan inte matchas för samtal. Inställningarna sparas i den privata tabellen från SQL 215. SQL 216 utökar bara spelreglerna för valda betaspelare.

### Favoriter och kompisminnen

1. Deltagarna i avatarsamtalen väljer själva **Klubbrummet → Alla simmare → Favoriter i Klubbrummet**. Välj favoritmat eller en hobby från listan och tryck **Spara delning**. Delningen är av från början och kräver ingen fri chatt.
2. I det privata chattestet kan du även skriva ”Du älskar pannkakor”, trycka **Kom ihåg** och sedan **Dela i Klubbrummet**. Bara favoriter som finns i spelets lista kan delas. Övrig fritext stannar i den privata chatten. Delade val kan också hanteras under **Mitt minne → Om mig**.
3. Nästa gång två avatarer har ett lyckat samtal, live eller automatiskt, kan varje avatar berätta om en favorit. Spelet lägger till två repliker lokalt. Inga favoriter skickas till språkmodellen för Klubbrummet. Vid nästa möte kan de lära sig något nytt eller ta upp något de redan minns.
4. **Min dag → Kompisminnen** visar vad respektive avatar har berättat och antal samtal om favoriter. Fråga ”Vad gillar Ebba?” i den privata chatten för att få ett spelsvar. Bara spelare som kan se varandra kan återkalla sådana minnen.
5. Ändra ett val eller välj **Dela inte** och spara för att ta bort den gamla favoriten även ur kompisarnas minnen och repriser. Den nya favoriten visas först efter ett nytt samtal. Att pausa automatiska samtal tar bort spelarens delning och favoritminnen med andra. Avstängt rum rensar alla delade favoriter.

### Automatiska samtal med personligt godkännande

1. Låt **Automatiska avatarsamtal utan godkännande i spelet** vara av. Som superadmin väljer du **Tillåt automatiska samtal med simmarnas godkännande** under **AI och tokens · Klubbrummet**. Välj bara de två avatarerna för att prova ett bestämt par. Spara. Inställningen är av från början och använder SQL 215.
2. Båda deltagarna väljer själva **Klubbrummet → Alla simmare → Häng när jag är borta → Tillåt i 7 dygn**. Det går bra att tacka ja vid olika tidpunkter. Båda måste fortfarande tillhöra testet och kunna se varandra när ett samtal startar. Välj **Stäng av automatiska samtal** för att avsluta i förtid och ta bort era automatiska samtal.
### Schema, Min dag och kostnader för båda lägena

Vercel anropar `/api/points?cron=legends-room` dagligen kl. 10 UTC. Konfigurera `CRON_SECRET` i driftsmiljön för schemat. För att prova direkt väljer superadmin **Hämta aktuella värden → Starta ett samtal nu**. Manuella försök och schemat delar gränsen på ett automatiskt försök per avatar och svensk kalenderdag.

På avatarkortet under **Min dag → Läs vårt AI-samtal** ser de två deltagarna sitt senaste automatiska samtal från idag eller igår. När en deltagare har ett tekniktips kan den andra välja en gratisövning.

Ett anrop skriver fyra repliker för ett par. Underlaget består av färdiga speltexter om den teknik avatarerna har tränat mest i Specialträning, eller om en gest. Namn, privata minnen och egna meddelanden ingår aldrig. Samma par får högst ett försök per svensk kalenderdag och varje deltagare har minst 90 sekunders väntetid till nästa försök. Uppspelning i repris är gratis. Livesamtal visas bara samma dag.

Grundinställningen är tre olika kompisar per avatar och 6 000 tokens för hela rummet per dag. Välj 1–4 samtal per avatar och 2 000–50 000 tokens per dag. Rummet tillåter högst 24 anrop per dag, inklusive automatiska samtal. Servern reserverar 2 000 tokens före varje anrop och ersätter reservationen med uppmätt förbrukning om den är känd. Misslyckade försök räknas också. När du sparar avslutas pågående besök. Om du utökar den tränarstyrda gruppen med samma reglage behåller befintliga par sina färdiga samtal. Övriga ändringar tar bort replikerna. Dagens förbrukning och sparade tekniker ligger kvar. Vid personligt godkännande behöver båda simmarna tacka ja på nytt.

## Teknikminne och lärandelogg

När ett möte i Klubbrummet ger ett färdigt AI-samtal med ett tekniktips sparar mottagaren kompisens moment i sin spelkarriär. Det gäller både livesamtal och automatiska samtal. Spelet hämtar momentet från kompisens starkaste tränade teknik. En gest, ett avbrutet samtal eller en replik i fri chatt ger ingen bonus. SQL 217 tar även med dagens sparade tips och gårdagens automatiska tips om samtalen finns kvar.

- Första tipset per simsätt och moment ger **10 % av momentets grundbelöning** på de tre följande passen med energi i just det momentet. Vid 10 Gainz i bröstbenspark får avataren 1 extra Gainz i bröstbenspark. Favoritbonus räknas separat. XP och det allmänna Gainz-saldot följer ordinarie regler.
- Specialträning, coachpass och motsvarande start-, vändnings- och uppgångsövningar räknas. Ett testlopp med energi tränar tajming. Flera set i ett coachpass räknas som ett pass per moment. Gratisövningar, tävlingar och pass i andra moment förbrukar inga bonuspass. Ett upprepat tips startar inte om bonusen.
- **Min dag → Mitt teknikminne → Visa historik** visar hur avataren lärde sig momentet, vem tipset kom från, tidpunkt, pass och bonus. Som superadmin kan du filtrera på deltagare i **Swim Legends → Inställningar → AI och tokens · Klubbrummet → Lärandelogg**. Loggen visar valda spelare. Tidigare kontakter visas som en klubbkompis. Där finns inga repliker.
- Sparandet och loggarna kostar inga tokens. När avataren svarar i fri chatt får modellen övningarnas namn, spelsteg och antal bonuspass kvar. Teknikminnet skickar inga namn eller tidigare samtal. Teknikerna finns kvar under hela spelkarriären och raderas med avataren.

## Min dag och mellanmål

I pratbubblan på avatarkortet visas **Min dag** när det finns något att berätta. Spelet hämtar dagens träning, lopp på Sverigetouren, mellanmål och tips från sparade spelhändelser. Det kostar inga tokens. Vid ett tekniktips kan du öva gratis eller gå till momentet och välja ett pass med energi.

**Klubbrummet → Automaten** erbjuder först samma gratisäpple som Feed när saldot är under 5. Ett betalt mellanmål fyller bara det som saknas till 5 energi. Varje energienhet kostar 5 mynt. Vid 2 energi kostar en påfyllning alltså 15 mynt. Simmaren väljer vara och bekräftar priset. Alla varor delar en väntetid på 168 timmar från köpet. Inga XP eller Gainz delas ut vid köp.

Med grundreglerna kan sju dagars dagsenergi och sju gratisäpplen ge 105 energi. Ett köp ger högst 5 extra energi under samma tid, ungefär 4,8 procent av den mängden. Energi från veckomål och övriga bonusar tillkommer.

## Drift och kostnader

Kör [SQL 214](../supabase/migrations/214_swim_legends_dialogue.sql) för att spara och publicera den nya typen av inställning i Balansstudion. Migrationen använder befintlig versionshistorik och samma publiceringsfunktion som övriga verktyg.

Servern använder `OPENAI_API_KEY` och som standard `gpt-5.4-mini`. Modellen kan väljas med `OPENAI_LEGENDS_MODEL`. Klubbens AI-inställning och månadstak gäller. I Balansstudion anropar bara **Skapa AI-förslag** OpenAI. Det går att skriva repliker manuellt utan AI.

Anropet använder [strukturerade svar](https://developers.openai.com/api/docs/guides/structured-outputs/) med `store: false`. Modellen får fasta skrivregler och namnet på en fördefinierad spelhändelse. Spelarnas uppgifter, spelmål, val och tränarnas utkast stannar utanför anropet. AI-loggen redovisar tränarkonto, modell, status och tokenåtgång under `legends_dialogue`. Repliktexterna sparas i Balansstudion först när tränaren sparar eller publicerar.

Fri chatt och samtal mellan avatarer använder också strukturerade svar med `store: false`. Servern kontrollerar [modereringen av fråga och svar](https://developers.openai.com/api/docs/guides/moderation/) innan svaret visas. Om kontrollen saknas visas inget svar. Spelet räknar själv ut spelprognoser, energi, XP och belöningar.

**Fler → Loggar → Swim Legends** redovisar modell, användare, anrop, tokens och uppskattad kostnad för repliker, fri chatt och Klubbrummet. Texten i samtalen ingår inte. Ett avatarsamtal räknas för båda deltagarnas dagsgräns. I kostnadsloggen bokförs det en gång på kontot som utlöste anropet. Under **Automatiska samtal** syns kostnaden på den avatar som pratar först. Beloppen är uppskattningar baserade på modellens pris och användning. Se [prislistan för GPT-5.4 mini](https://developers.openai.com/api/docs/models/gpt-5.4-mini).
