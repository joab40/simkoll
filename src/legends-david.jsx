import React from 'react'
import Prototype from './legends-leo.jsx'
import { Choices, Colors, Extras } from './legends-design.jsx'
import { patterns } from './legends-graphics/leo/kit.js'
import { davidArtist, raceKit, randomRaceKit } from './legends-graphics/david/render.js'
import image from './legends-graphics/david/david.png'

function Jammers({kit,change}) {
  return <>
    <Colors label="Badbyxor" value={kit.shorts} change={shorts=>change({shorts})}/>
    <Colors label="Sidopaneler" value={kit.panels} change={panels=>change({panels})}/>
    <Colors label="Detaljfärg" value={kit.trim} change={trim=>change({trim})}/>
    <Choices label="Mönster" items={patterns} value={kit.pattern} change={pattern=>change({pattern})}/>
  </>
}

function RaceGear({kit,change}) {
  return <>
    <Colors label="Klubbmössa" value={kit.cap} change={cap=>change({cap})}/>
    <Colors label="Spegelglas" value={kit.lens} change={lens=>change({lens})}/>
  </>
}

const david = {
  name:'David', subtitle:'Sundsvall', image, artist:davidArtist,
  original:raceKit, randomKit:randomRaceKit,
  groups:[['Badbyxor','jammers',Jammers],['Simprylar','cap',RaceGear],['Tillbehör','watch',Extras]],
  references:{leo:'Leo',original:'Original'},
}

export default function DavidPrototype() {
  return <Prototype figure={david}/>
}
