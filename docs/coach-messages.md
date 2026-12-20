# Tränarnas meddelandevy

Tränarvyn använder `CoachMessages`: tre separata kanaler, Tränarinfo,
Klubbflödet och Privat. Bara vald kanal hämtas första gången; redan besökta
kanaler behåller data och utkast i komponentminnet. Dolda kanaler pollas inte.
Öppning för en viss simmare går direkt till privatfliken med vald mottagare.

Klubbflödet använder samma `PeppChannelPanel` som simmarna: kronologiska bubblor,
datumavdelare, reaktioner, emojis och senaste-meddelande-knapp. Tränare skriver
offentliga `community_posts` som Tränarna, inte poänggivande simmarpepp. Inga
nya citerade tränarsvar införs (publiceringsschemat saknar sådana fält).
Tränarna kan ta bort offentliga tränarmeddelanden med samma RADERA-bekräftelse
som tidigare. Tränarinfo och privata svar behåller befintliga serveråtgärder.

## Bilder i Tränarinfo

Tränare kan välja eller klistra in upp till 24 bilder i ett enda meddelande.
Bläddra i förhandsraden för att ta bort en viss bild före sändning.
En mottagare ser upp till tre bilder i chatten. Öppna en bild och svep,
använd piltangenterna eller välj Föregående och Nästa. Zoom, nedladdning
och delning gäller den bild som visas.

Kör [SQL 175](../supabase/migrations/175_coach_info_albums.sql) efter SQL 173
före driftsättning. Lagringen är fortsatt privat. Behörigheten kontrolleras
mot meddelandet och aktuell grupp när servern lämnar ut bilder och albumnycklar.

Webbläsaren gör JPEG-filer på högst 900 kB och små förhandsbilder, en i taget.
Upp till tre bilder skickas direkt. Större album laddas upp i omgångar om tre
för att hålla varje anrop under [Vercels gräns](https://vercel.com/docs/functions/limitations).
Vid 24 bilder blir det högst 21,6 MB i lagringen och cirka 28,8 MB för själva
bilddatan under uppladdningen med base64. Mottagare och text kontrolleras
vid publicering. Databasen förbrukar uppladdningen och sparar meddelandet
i samma transaktion. Först därefter köas en push för meddelandet.

Ofullständiga uppladdningar förfaller efter en timme. Daglig städning körs
med den befintliga schemalagda tränarsammanfattningen. Kontrollera att
`CRON_SECRET` är konfigurerad och att jobbet körs. Städningen har tio minuters
marginal för pågående anrop och försöker igen vid lagringsfel. Lokala utkast
försvinner om sidan laddas om.

Simmaren öppnar Meddelanden på startsidan och väljer Tränarinfo för att se albumet.

Nya album skickar med en liten JPEG med upp till tre bildrutor i första
uppladdningen. Förhandsbilden läses när albumet närmar sig skärmens
synliga del. Samma behörighetskontroll och radering gäller som för
originalen. Om förhandsbild saknas hämtas de synliga originalen.
Bildvisaren återanvänder upp till tre hämtade bilder medan den är öppen.
När den stängs släpps de från visaren.

För gruppmeddelanden i Tränarinfo kan webbläsaren återanvända bilder och
förhandsbilder i upp till 24 timmar från första hämtningen. IndexedDB lagrar
högst 40 krypterade filer, totalt högst 36 MB bilddata. Den äldsta filen
tas bort först. En visning förlänger inte tiden. Simkoll kontrollerar åldern
vid läsning och städar vid start, varje timme och vid nya sparningar. När
appen är stängd kan utgångna filer ligga kvar till nästa start. Utloggning
och profilbyte tömmer bildcachen.

Servern skickar nycklar för synliga gruppalbum tillsammans med meddelandena.
Nycklarna hör till session, konto och meddelande och sparas inte i IndexedDB.
Bilder återanvänds endast med en lyckad kanalläsning som är yngre än 35 sekunder.
Vid ändrad grupptillhörighet eller borttagning kan den redan öppna vyn därför
visa en tidigare hämtad bild fram till nästa uppdatering. Utan aktuell nyckel
eller fungerande webbläsarlagring hämtas bilden som vanligt. Privata dialoger
och inloggning med delad tränarkod använder inte bildcachen.

## Bilder i privata dialoger

Kör [SQL 176](../supabase/migrations/176_private_message_albums.sql) efter SQL 175.
Tränare kan bifoga 1–24 bilder under Privat och i privata svar på frågor i
Tränarinfo. Välj simmare först. Simmaren kan öppna albumet från startsidan
eller dialogen. Simmarens egna svar är fortfarande textmeddelanden.

Uppladdningen hör till tränaren och den valda dialogen. Även en enstaka
bild laddas upp före publiceringen. Bara mottagaren och tränarna får
hämta bilderna. Gruppinställningen för Tränarinfo påverkar inte dialogen.
När meddelandet tas bort upphör åtkomsten direkt. Om lagringen inte kan
rensas direkt, eller om simmarens profil tas bort, hanterar det dagliga
städjobbet filerna.

## Viktig notis

Klockan bredvid Bild gäller ett utskick och är avstängd från början.
För privata meddelanden får bara den valda simmarens anslutna enheter
notisen, förutsatt att privata notiser är aktiverade.
Mottagarurvalet och befintliga notisinställningar gäller även vid hög prioritet.
Notisen har en särskild rubrik. Simkoll begär två korta vibrationer för
simmarnas enheter som stöder [vibrationsmönster](https://developer.mozilla.org/en-US/docs/Web/API/ServiceWorkerRegistration/showNotification).
På [iPhone styr systemets inställningar](https://support.apple.com/sv-se/guide/iphone/iph07c867f28/27/ios/27).
Kör hela [SQL 178](../supabase/migrations/178_optional_message_confirmation.sql)
efter SQL 176 eller 177. Filen innehåller också förutsättningarna från 177.
Den kan köras igen och behåller tidigare bekräftelser. Kör inte 177 efter 178.
Viktiga meddelanden markeras i orange. Kräv bekräftelse är avstängt
från början. Enbart utskick där tränaren väljer detta fästs överst i
simmarens Tränarinfo tills simmaren väljer ”Jag har läst och förstått”.
Visningar, reaktioner och pushinställningar är separata från bekräftelsen.
I chatten öppnar tränaren Visa bekräftelser för att se vilka som återstår.

Mottagarna registreras när meddelandet sparas, även för album. Bara aktiva,
godkända simmare med fortsatt åtkomst räknas. Testprofiler ingår inte.
Vid gruppbyte försvinner kravet om simmaren tappar åtkomst. Den som kommer
in i en grupp senare behöver inte bekräfta gamla utskick. Tränarassistenten
kan visa återstående namn för senaste grupputskicket med bekräftelsekrav i aktuellt
urval. Listan skickas inte till språkmodellen och sparas inte i chatthistoriken.

## Laddning och latens

Tidigare laddade två komponenter samma kompletta `/api/community`-svar: även
tränarinfon väntade på klubbflöde, reaktioner och privat inkorg. Dessutom var
inforutan helt dold tills hämtningen var klar.

* `?openChat=true` läser bara inställningar, infofrågor, visningsidentiteter och
  privata svar som hör till just de synliga frågorna. Inget klubbflöde, reaktioner,
  privata pepp eller full privat inkorg behövs.
* `?channel=club` använder befintlig publika flödeslogik men hoppar över frågor,
  privat inkorg, länkade privata svar och privat pepp.
* `?channel=private` är endast för tränare och läser inkorg + visningsidentiteter.
* Befintligt komplett GET-svar finns kvar för andra klienter, inklusive simmarnas
  vanliga peppvy. Ingen DB-migrering behövs.

En omedelbar laddningsruta reserverar plats. Laddningsfel skiljs från tomma
kanaler, och uppdateringsfel behåller senaste lyckade data med en synlig varning.
Synlig kanal uppdateras var 30:e sekund samt vid fokus/återkomst och privata svar;
inaktiva fönster/kanaler pollas inte. Samtidiga läsningar dedupliceras. Mutationer
avbryter äldre läsningar, så att ett gammalt svar inte skriver över ett nytt
meddelande. Publicering kvitteras direkt med den sparade posten, därefter hämtas
övriga ändringar i bakgrunden. Frågeparametrar med `Date.now()` behövs inte;
API-svar är redan `no-store`.

Detta minskar beroenden och dubbelarbete; någon produktionslatens i sekunder
har inte mätts. Serverns kallstart/nätverk kan fortfarande påverka laddningen.

## Integritet och bevarade gränser

Meddelandetexter och albumnycklar stannar i komponentminnet. Bildcachen beskrivs ovan.
Kod/roll/simmarbyte skapar ny chatinstans och avbryter den tidigare instansens
begäran. Privata frågor filtreras i både SQL och servermappning; länkade svar
kräver fortfarande rätt mottagare. Tränarnas privata inkorg kan inte nås med
simmarroll. Simmares privata pepp visas aldrig i tränarnas inkorg.

Den nya klubbvyn har inte knappen Förbättra text med AI. Flytten stoppades av
automatisk säkerhetsgranskning eftersom utkast kan innehålla personuppgifter
och skickas till OpenAI; separat godkännande behövs innan den återinförs här.
Ingen ny AI- eller annan extern textöverföring tillkommer i detta arbete.

## QA

`/coach-messages-qa.html` använder de riktiga komponenterna med enbart fiktiva
data och en lokal mock. Där finns simulerad fördröjning, läsfel och en anropslista.
`?viewport=mobile` visar 390 px iframe. Testerna `community-channels*` kontrollerar
isolerade serverläsningar, sekretess, rollgränser, deduplicering, avbrutna/stale
begäranden och gemensam klubbflödespresentation. Inga verkliga meddelanden skickas.
