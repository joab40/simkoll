# Avatarer i Swim Legends

Spelvyerna använder `index.js`. Grafiken får läsa spelarens utseende och rita
ett ögonblick av en rörelse. Poäng, rekord, energi och sparade val hör till
spelet och ska fungera även när illustrationerna byts ut.

* `materials.js` innehåller paletter. Befintliga färger och val i
  `shared/legends-player.js` har sparade index. Lägg nya val sist.
* `portrait.js` ritar helfigur och utsnitt för spelarkarriären.
  Behåll registreringen för ansikte, axlar, höfter och fötter när en
  illustration ändras. Kontrollera även ansikts- och klädminiatyrerna.
* `caps.js` ritar samma mössmotiv i porträtt, profil och utrustningsval.
* `training.js` ritar stationerna i träningscentret. Gym och landträning
  delar konturer för böjda armar och ben med simmaren i `limb.js`.
* `pool.js` översätter flykt, glid och simning till position och kroppsvinkel.
  `side-swimmer.js` ritar profilen med höften som origo. Den kan ersättas med
  en ny illustration så länge samma position, vinkel och rörelsefas används.

## Kontroll vid grafikbyte

Jämför de fyra grundfigurerna med och utan mössa, olika kroppsbyggnader
och dräkter. Kontrollera händer och fötter på pallen, genom vattenytan
och vid övergång till simning. Spela även mot ett tidigare rekord.
Rekordskuggan och spelaren använder samma figur med olika tidsförlopp.
Beräkningarna för Startakademin ligger i `shared/legends-academy.js` och
testas med `node --test tests/legends-academy.test.mjs`.

## Avatarstudio och Nova i tränarvyn

Avatarstudion laddar den illustrerade grafiken i `nova/` separat. Nova,
Ren, Lia och Leo har samma sparade id:n som i `shared/legends-player.js`.
`legends-wardrobe.jsx` läser både äldre enskilda figurer och hela lag.
Spelarkarriären och minispelen använder sina befintliga figurer.

`legends-studio-figures.jsx` håller förhandsvisad träning per lagmedlem
separat från utseendet. Gym, Sprint och Distans simuleras. Mitt testspel
läser bara sparade Gainz från tränarens lokala testspel. `build.js` ger
begränsade vikter för konturerna. Träningsvalen sparas aldrig på kontot.

`motion.js` beräknar en pose från rörelsens id och en tid mellan 0 och 1.
Dräkt och axlar använder samma koordinater. I streamline följer händerna
axelbredden och möts ovanför huvudet. `render.js` styr hur händer,
armar och kläder överlappar. Samma renderer används i Nova · Prototyp
för jämförelsen med den äldre pixelgrafiken.

`face.js` ritar ansiktsdragen och styr ögonlock och leenden. I `hair.js`
ritas hårfästet separat från knuten och flätan som rör sig med huvudet.
Frisyrer och mössor återanvänds i både miniatyrer och helfigur. Kontrollera
flätan vid axeln och handen när simmaren justerar glasögonen. Leo vänder
sig åt vänster, så kontrollera även flaggornas riktning.

Kontrollera alla fem
rörelser, särskilt axelbanden på vägen upp och ner. Testa med
`node --test tests/legends-nova.test.mjs`.

## Leo i tränarvyn

Leo · Prototyp visar en stillastående, illustrerad grundpose. Fliken hämtar
`leo/leo.png` först när den öppnas. Utrustningen och ångrahistoriken finns
bara i den öppna förhandsvisningen. Jämförelsen använder Avatarstudions
grundfigur och det ordinarie omslaget utan att läsa någons sparade lag.

* `leo/kit.js` beskriver de oberoende valen. Mössor och glasögon använder
  befintliga id:n. Valen för prototypen ingår inte i spelarens sparformat.
* `leo/fabric.js` använder grundbildens blå nyanser för tyg och vita detaljer.
  Mönster färgas med detaljfärgen. Flaggan och händerna ska förbli orörda.
* `leo/render.js` placerar mössa, glasögon och handledstillbehör på grundposen.
  Koordinaterna är anpassade för 1024 × 1536. Nya poser behöver egna fästpunkter
  och materialytor. Kontrollera särskilt hårfäste, öron, ärmar och handleder.

Kör `node --test tests/legends-leo.test.mjs`. Prova jämförelserna i alla
tre utsnitten och kontrollera att Återställ tar tillbaka omslagets färger.
