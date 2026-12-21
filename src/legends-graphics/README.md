# Avatarer i Swim Legends

Spelvyerna använder `index.js`. Grafiken får läsa spelarens utseende och rita
ett ögonblick av en rörelse. Poäng, rekord, energi och sparade val hör till
spelet och ska fungera även när illustrationerna byts ut.

* `materials.js` innehåller paletter. Befintliga färger och val i
  `shared/legends-player.js` har sparade index. Lägg nya val sist.
* `portrait.js` ritar helfigur och utsnitt för bland annat avatarstudion.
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

## Nova i tränarvyn

Fliken Nova · Prototyp laddar `legends-nova.jsx` separat. Den jämför
grundmodellen från `portrait.js` med en fristående tecknad Nova i `nova/`.
När en träningsprofil väljs visas två synkroniserade versioner av den nya
Nova med och utan träning. `build.js` ger begränsade vikter för konturerna.
Gym, Sprint och Distans simuleras. Mitt testspel läser bara sparade Gainz
från tränarens lokala testspel. Prototypen skriver inga speldata.

Axlar och dräkt följer samma transform. Den bortre armen ritas bakom
dräkten under hela firandet. `motion.js` beräknar en pose
från rörelsens id och en tid mellan 0 och 1. `render.js` använder samma
pose för animering, tidsreglage och miniatyrer. Testa rörelserna med
`node --test tests/legends-nova.test.mjs`.
