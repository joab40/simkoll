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

## Drift

Kör [SQL 214](../supabase/migrations/214_swim_legends_dialogue.sql) för att spara och publicera den nya typen av inställning i Balansstudion. Migrationen använder befintlig versionshistorik och samma publiceringsfunktion som övriga verktyg.

Servern använder `OPENAI_API_KEY` och som standard `gpt-5.4-mini`. Modellen kan väljas med `OPENAI_LEGENDS_MODEL`. Bara ett aktivt val av **Skapa AI-förslag** anropar OpenAI. Klubbens AI-inställning och månadstak gäller även här. Det går att skriva repliker manuellt utan AI.

Anropet använder [strukturerade svar](https://developers.openai.com/api/docs/guides/structured-outputs/) med `store: false`. Modellen får fasta skrivregler och namnet på en fördefinierad spelhändelse. Spelarnas uppgifter, spelmål, val och tränarnas utkast stannar utanför anropet. AI-loggen redovisar tränarkonto, modell, status och tokenåtgång under `legends_dialogue`. Repliktexterna sparas i Balansstudion först när tränaren sparar eller publicerar.

Spelet väljer bland färdiga repliker och räknar själv ut spelprognoser, energi, XP och belöningar. Det finns ingen öppen fritextchatt i den här funktionen.
