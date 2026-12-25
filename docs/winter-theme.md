# Vintertema · Snö

Det befintliga temat **Snö ❄️** (`swimmerTheme: snow`) har en mörk vinterhimmel, mjuka snödrivor, granar och en egen SVG-snögubbe med simglasögon, mössa och halsduk. Simmarnas känslor och räknare ligger framför dekoren; landskapet får en egen nederkant så att inga svar, stjärnor, knappar eller tävlingsbudskap täcks. Inchecknings- och träningskort får ljusa frostiga detaljer och veckokortet en liten vinterkompis. Dekorationerna är inte tränings- eller hälsosignaler och tillför inga poäng eller krav.

De 16 små flingorna använder endast CSS-transformer. Mobil visar högst tio. Snögubben vinkar försiktigt. En IntersectionObserver pausar rörelsen utanför vyn, även när ett annat karusellkort är synligt; dold flik pausar också. Inga bildhämtningar, extra API-anrop, canvasloopar, tidsstyrda nätverksanrop eller AI används.

**Säsongsteman av:** standardvyn, utan vinterdekorationer. **Visuella effekter av:** statisk vinterdekor. **Minskad rörelse i webbläsare/enhet:** inget snöfall eller vinkande, men vinterscenen finns kvar. Dekor är `aria-hidden`, saknar fokus och blockerar inte klick. Halloween och Jul ändras inte. Befintligt temaval används; ingen SQL, nya inställningsnycklar eller automatisk ändring av klubbens val görs.

`winter-qa.html` visar de riktiga vinterkomponenterna med fiktiva känslor och lokala testknappar. `?viewport=mobile` ger en 390-pixelsförhandsvisning. Inga riktiga svar eller inställningar läses eller sparas.

## Nyår 🎆

Som superadmin kan du välja **Inställningar → Simmarvy & AI → Simmarnas välkomstpepp → Nyår**. Välj temat för att förhandsvisa motivet. Slå på **Säsongsteman** och spara för att visa det för klubben. Byt tillbaka när firandet är över. Ingen automatisk ändring av klubbens tema sker vid årsskiftet.

I december visar hälsningen det kommande årtalet. I januari visas samma årtal med svensk tid. Fyrverkerierna är stilla när **Visuella effekter** är avstängda eller enheten har minskad rörelse. Den illustrerade scenen hämtas vid behov. Telefoner upp till 640 pixlars skärmbredd får mindre bildfiler.

Förhandsvisa lokalt via `/winter-qa.html?theme=new-year`. Lägg till `&responses=0` eller `&responses=57` för att testa olika gruppstorlekar.

## Januari 🦭

Välj **Inställningar → Simmarvy & AI → Simmarnas välkomstpepp → Januari** som superadmin. Du ser en förhandsvisning direkt. Slå på **Säsongsteman** och välj **Spara inställningar** för att visa temat för simmarna. Januari är ett eget val. Nyår och Snö finns kvar och inget tema byts automatiskt.

Sälungen, sjöboden och norrskenet ligger under gruppens svar. Snöfallet och ljusskiftningarna stannar när scenen hamnar utanför skärmen eller fliken döljs. Stäng av **Visuella effekter** eller välj minskad rörelse på enheten för att visa en stillbild. Bilderna hämtas först när januari visas, med mindre filer på mobil.

Förhandsvisa lokalt med fiktiva svar via `/winter-qa.html?theme=january`.
