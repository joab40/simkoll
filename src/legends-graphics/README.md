# Avatarer i Swim Legends

Spelvyerna använder `index.js`. Grafiken får läsa spelarens utseende och rita
ett ögonblick av en rörelse. Poäng, rekord, energi och sparade val hör till
spelet och ska fungera även när illustrationerna byts ut.

* `materials.js` innehåller paletter. Befintliga färger och val i
  `shared/legends-player.js` har sparade index. Lägg nya val sist.
* `legends-illustration.jsx` ritar helfigur och utsnitt för spelet, studion
  och provrummet. `portrait.js` ger reservgrafik om en bild inte kan hämtas.
  Behåll registreringen för ansikte, axlar, höfter och fötter när en
  illustration ändras. Kontrollera även ansikts- och klädminiatyrerna.
* `face/` används i Ansiktsstudion och i simmarens Mitt ansikte. Lägg till en referens i
  `model.js`, mät landmärkena i originalbildens koordinater i `rig.js` och
  kontrollera bryn, iris, mössa och glasögon i `render.js`. Ändra aldrig
  originalbilden mellan två reglageändringar. `sample.js` samplar alltid
  från samma underlag. Tränarens utkast stannar i webbläsaren. Simmarens
  ändringar följer med vid ordinarie profilsparning som `model.face` enligt
  `shared/legends-face.js`. Irisfärgen ligger kvar i `model.eyes`.
  Sparade klädstilar innehåller inga ansiktsdrag.
* `caps.js` ritar samma mössmotiv i porträtt, profil och utrustningsval.
* `identity.js` samlar figurernas proportioner, material och klädval för
  minispelen och 3D-arenan. `gamePortrait` använder samma ansiktslager som
  Avatarstudion. Bilden ritas om när den har laddats utan att övningen startar om.
* `training.js` ritar stationerna i träningscentret. Gym och landträning
  delar konturer för böjda armar och ben med simmaren i `limb.js`.
* `pool.js` översätter flykt, glid och simning till position och kroppsvinkel.
  `side-swimmer.js` ritar profilen med höften som origo. Den kan ersättas med
  en ny illustration så länge samma position, vinkel och rörelsefas används.

## Kontroll vid grafikbyte

Jämför de fem grundfigurerna med och utan mössa, olika kroppsbyggnader
och dräkter. Kontrollera händer och fötter på pallen, genom vattenytan
och vid övergång till simning. Spela även mot ett tidigare rekord.
Rekordskuggan och spelaren använder samma figur med olika tidsförlopp.
Beräkningarna för Startakademin ligger i `shared/legends-academy.js` och
testas med `node --test tests/legends-academy.test.mjs`.

## Grafikstudion 2.0 i tränarvyn

I **Prova på alla fem i 3D** visas samma val i illustrationen och på
arenans simmare. Dra i bilden för att rotera. Välj kameravy, simsätt,
tempo och uttryck. Förhandsvisningen använder exempeldata och ändrar
inga spelarprofiler. Även val av badmössa och glasögon följer med när
du växlar grundfigur.

I `legends-arena/portrait.js` formas huvudet utifrån figuren och sparade
ansiktsdrag. Mösskanten följer huvudets tvärsnitt. För porträtten i
provrummet finns motsvarande konturer i `team/cap.js`. Kontrollera
panna, tinning, rem och öra både med och utan glasögon. Jämför
även med håret framme och kontrollera att händerna når väggen vid
målgång. Kör `node --test tests/legends-portrait.test.mjs`.

I `legends-graphics-studio.jsx` finns ingångarna till Avatarstudio,
Animationsstudio, Simteknikstudio, Utvecklingsstudio, Arenastudio och Grafiklabbet.
Översikten använder spelets grundfigurer. Dave och Jon är bildreferenser
för alla fem. `references.js` anger visningsordningen och väljer den andra
referensen om båda platserna annars skulle visa samma figur.

I rörelse öppnar Animationsstudion med översiktens grundfigurer och utsnitt.
När Animationsstudion öppnas direkt använder den tränarens lokala lag.
Både jämförelsen i par och Alla fem delar bildruta, hastighet och träningsprofil.
Grafiklabbet samlar prototyperna för Nova, Jon och Dave. Varje prototyp
laddas först när den öppnas och dess val stannar i förhandsvisningen.

## Simteknikstudion 3.0

Välj en grundfigur, ett simsätt och 50, 100 eller 200 m i kortbana. För frisim
finns även 400 m. Avatarstudion använder tränarens lokala utseenden.
Jämför visar klubbens publicerade rörelse eller en annan distansrytm
vid samma tidpunkt med samma kamera. Klicka på en fas under Simcykel,
stega 1/60 sekund i taget eller spela i 10 % hastighet. Leder visar
väggkontakt och Spår följer hand, fot, höft och axel under en cykel.

Väggkameran visar sista fem meterna in och de första femton ut. Vid
öppen vändning går knäna mot magen efter tvåhandsisättningen och
fötterna får fäste innan benen sträcks ut. I bröstsim kommer en
fjärilskick före svaldrag, återföring med bröstspark och glid.
I övriga simsätt räknas antalet kickar fram från frekvens och tiden
till uppgången. Ett manuellt antal begränsas av tillgänglig tid.

Distansen väljer en grundrytm. I medley används delsträckans längd.
Simfrekvens och övriga reglage justerar alla distanser för ett simsätt.
Äldre sparade versioner får grundvärden för nya reglage när de öppnas.
Originalet i historiken ligger kvar oförändrat.

`legends-arena/technique-scene.js` använder arenans figur och skelett.
I `shared/legends-technique.js` finns reglagen och deras gränser. SQL 193
sparar klubbens utkast och publicerade versioner separat för rörelser och
Simbutiken. Nya lopp får den publicerade rörelsens versionsnummer.
Vid repris läser servern samma version. Äldre lopp utan nummer använder
grundrörelserna. Minispel använder relevanta delar av den publicerade
profilen när spelet öppnas. Rörelserna påverkar varken poäng eller tider.
Kör `node --test tests/legends-{arena,technique,rendering,studio}.test.mjs` för
att kontrollera bland annat andningssida, voltvändningar och svaldrag.

## Avatarstudio och Nova i Grafiklabbet

Avatarstudion laddar illustrationerna via `legends-illustration.jsx`. Nova,
Max (tidigare Ren), Lisa (Lia), Jon (Leo) och Dave (David) har samma sparade id:n som i `shared/legends-player.js`.
`legends-wardrobe.jsx` läser både äldre enskilda figurer och hela lag.
Spelarkarriären visar omslagsfigurerna vid figurval och i porträtt.
I simhallen och Min utveckling visas den personliga figuren med
rörelsegrafiken. Minispelen ritar rörelser med egna leder och samma klädfärger.

`legends-studio-figures.jsx` håller förhandsvisad träning per lagmedlem
separat från utseendet. Gym, Sprint och Distans simuleras. Mitt testspel
läser bara sparade Gainz från tränarens lokala testspel. `build.js` ger
begränsade vikter för konturerna. Träningsvalen sparas aldrig på kontot.

I den äldre prototypen beräknar `nova/motion.js` en pose från rörelsens id och en tid mellan 0 och 1.
Dräkt och axlar använder samma koordinater. I streamline följer händerna
axelbredden och möts ovanför huvudet. `render.js` styr hur händer,
armar och kläder överlappar. Samma renderer används för Nova i Grafiklabbet
för jämförelsen med den äldre pixelgrafiken.

`face.js` ritar ansiktsdragen och styr ögonlock och leenden. I `hair.js`
ritas hårfästet separat från knuten och flätan som rör sig med huvudet.
Frisyrer och mössor återanvänds i både miniatyrer och helfigur. Kontrollera
flätan vid axeln och handen när simmaren justerar glasögonen. Jon vänder
sig åt vänster, så kontrollera även flaggornas riktning.

Kontrollera alla fem
rörelser, särskilt axelbanden på vägen upp och ner. Testa med
`node --test tests/legends-nova.test.mjs`.

## Kläder och illustrerade poser

Samma val i `shared/legends-outfit.js` används för alla fem figurerna.
`team/`, `leo/` och `david/` innehåller grundposerna. Kontrollera fästpunkter för
glasögon, mössa, handleder och fenor i `leo/render.js`. Varje pose har
egna färgytor i `leo/fabric.js`. Frisyrer, mössor och glasögon
ritas ovanpå grundposen i samma skala. `team/hair.js` passar in håret
vid öronen. När Lias fläta döljs används en grundbild med synlig axel.
Glasögonens form och färger finns i `goggle-styles.js`. Lägg till nya val
sist i både `options.goggles` och `goggles` för att behålla sparade modeller.
`goggleOrder` styr visningsordningen. `team/goggles.js` ritar produkten och
passar in linserna på varje ansikte. Kontrollera båda lägena med och utan
mössa. Davids ursprungliga Smaragd finns i `david/headgear.js`.

`team/head.js` använder samma ansikte och frisyr i rörelse. Den fäster
huvudet vid nacken och håller glasögonen på ett eget lager. Själva
rörelsekroppen använder lederna i `animation/`. Vid ett frisyrbyte behåller
både studion och spelet vald vy. Kontrollera genom att byta mellan Kort
och Lockigt på Jon, med och utan mössa, i helfigur och i rörelse.

`avatarOrder` i `shared/legends-player.js` styr figurvalets ordning.
`relayTeam` ger den valda spelaren första sträckan och väljer tre andra
simmare. Lagkappen har alltid fyra sträckor.

Vid bassängkanten väljer spelaren en överdel och en underdel var för sig.
`deckTop` läser även äldre stilar med både klubbtröja och standardplagg.
`wearTop` byter hela överdelen. `swimwearOnly` tar också av klubbshortsen.
När överdelen avviker från grundfigurens original används den ledade
figuren även i stillbilder, så att originalplagget inte syns i porträttet.
`animation/club-wear.js` ritar både klädvalen och plaggen på figuren.
`design.clubTop` och `design.clubBottom` utelämnas när plagget tas av.
Klubbmössan behåller id 14. `club-crest.js` delar märket mellan plaggen
och mössan. I Simbutiken kan `capPrint` följa med en provning av en mössa.
Motivet ändrar varken pris eller bonus.

`shared/legends-player.js` validerar design och tre kompakta kläduppsättningar.
Köp och träningsbonusar ligger separat i `training_state`. Vid köp med
provning kontrolleras båda versionerna och allt sparas i samma skrivning.

## Jon i tränarvyn

Jon i Grafiklabbet visar en stillastående, illustrerad grundpose. Utrustningen och ångrahistoriken finns
bara i den öppna förhandsvisningen. Jämförelsen använder tidigare grafik
och det ordinarie omslaget utan att läsa någons sparade lag.

* `leo/kit.js` beskriver de oberoende valen. Mössor och glasögon använder
  befintliga id:n. Prototypens egna val sparas bara i minnet.
* `leo/fabric.js` använder färgytor för tyg och detaljer.
  Mönster färgas med detaljfärgen. Flaggan och händerna ska förbli orörda.
* `leo/render.js` placerar mössa, glasögon och handledstillbehör på grundposen.
  Koordinaterna är anpassade för 1024 × 1536. Nya poser behöver egna fästpunkter
  och materialytor. Kontrollera särskilt hårfäste, öron, ärmar och handleder.

Kör `node --test tests/legends-leo.test.mjs`. Prova jämförelserna i alla
tre utsnitten och kontrollera att Återställ tar tillbaka omslagets färger.

## Animationsstudio i tränarvyn

`animation/motion.js` ger en pose vid valfri tid i en slinga. Varje simmare
har egna mått för axlar och armar samt egna fästpunkter för nacke, händer
och glasögon. När handen når tinningen beräknas även armbågens djup.
Tidslinjen, miniatyrerna och alla jämförelsevyer använder samma poser.

`animation/render.js` används också av `MovingFigure` i Avatarstudio och
spelets läge I rörelse. `arm.js` ritar överarmen bakom bröstkorgen och
underarmen framför den. `hand.js` styr hur de fyra fingrarna och tummen
böjs i varje gest. Samma koordinater används när pekfingret når glasögonen.
`body.js` ritar Leos tröja. `swimmers.js` hanterar övriga dräkter och
benen som står kvar på bassängkanten. Minispelen har egna rörelser och använder
`gameDimensions` för att visa samma storlek och kroppsform.

`proportions.js` kombinerar avatarens storlek och kroppsform. Storlek
saknas på äldre konton och visas då som M. Både grundbild och rörelse
skalas kring fötterna i helfigur. Beskärningar och lager för animering
använder originalmåtten. I Utvecklingsstudion och Min utveckling läggs en extra
skala för tillväxt ovanpå avatarens valda proportioner, med samma fästpunkt
och ett fast kamerautsnitt för hela tidslinjen.

`development.js` simulerar upp till 24 månader med fyra likadana veckor per
månad. Simning, gym och landträning delar på veckans energipott.
Simningens andel delas mellan sprint, distans och teknik. Finjustering påverkar bara
utseendet. Tränarens lokala lag läses vid start. Simuleringen skriver inget
till spelkonton. Den delar `careerProgress` med spelarens Min utveckling.

## Min utveckling

Varje spelkonto har en karriär. Grundfiguren låses när simmaren skapas.
Spelaren kan fortsätta ändra smeknamn, utseende och kläder.
Nova och Lisa simmar i klassen Tjejer. Jon, Max och Dave simmar i klassen Killar.
Äldre sparade tävlingsklasser behålls. Servern
läser bara den inloggade simmarens registrerade pass från startveckan
och matchar simträningens fokus enligt träningsdagbokens regler. Varje
intjänad energipoäng ger 0,4 XP och varje använd energipoäng ger 0,6 XP.
De aktiva veckomålens genomsnittliga måluppfyllelse ger högst 100 energi
totalt. Alla övningar delar på den energin. Bonus från utrustning ger extra
Gainz för egenskaperna. SQL 192 bevarar äldre träningskrediter och tidigare
intjänade bonusar fortsätter att räknas in i nivåerna. Beräkningen
utgår från aktuella registreringar och mål, så rättelser räknas med.
I en vilovecka kan tidigare sparad energi användas. Avatarens storlek
och form har ingen påverkan på tävlingstider eller poäng.

`shared/legends-history.js` sparar de senaste 13 spelveckornas tillskott
per övning i samma villkorade skrivning som omgången. Det räcker för
jämförelserna med veckans start och måndagen för fyra och tolv veckor
sedan. Äldre Gainz utan datum räknas bara där underlaget är tillräckligt.
En ny karriär efter en nollställning får egen historik.
Kör `node --test tests/legends-{development,progress,player}.test.mjs`
för att kontrollera tillväxt, träningsmix, historik och kontogränser.

Ändringarna i Animationsstudion stannar i förhandsvisningen. Jämför kan
visa en referens, grundbilden med vald utrustning, spelets utsnitt eller
alla fem i samma bildruta. Jon har
även ett utsnitt från `public/swim-legends-studio.jpg` (1500 × 750).
Kontrollera konturen i `coverLeo` om omslaget ändras.

Kör `node --test tests/legends-animation.test.mjs`. Pausa vid streamline
och växla mellan Grundform och Gym med Visa leder aktiverat. Granska
även händerna vid glasögonen och jämför med I rörelse på mobil.
