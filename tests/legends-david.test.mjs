import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { davidZone, raceKit, randomRaceKit } from '../src/legends-graphics/david/render.js'
import { initial, options, presets } from '../shared/legends-player.js'
import { fittings, needsMotionPreview } from '../src/legends-graphics/leo/render.js'
import { teamFabricAt } from '../src/legends-graphics/leo/fabric.js'
import { wearsJammers } from '../src/legends-graphics/portrait.js'
import { wardrobe, patterns } from '../src/legends-graphics/leo/kit.js'

test('David uses the full transparent canvas registered for his race kit',()=>{
  const png=readFileSync(new URL('../src/legends-graphics/david/david.png',import.meta.url))
  assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20),png[25]],[1024,1536,6])
})

test('Dye masks preserve the crest, lettering, goggle strap and skin',()=>{
  assert.equal(davidZone(506,34,22,21,25),'cap')
  assert.equal(davidZone(560,149,11,146,22),'lens')
  assert.equal(davidZone(448,925,19,19,20),'shorts')
  assert.equal(davidZone(405,960,1,50,123),'panels')
  assert.equal(davidZone(426,963,0,177,226),'trim')
  for(const sample of [[464,73,248,215,15],[490,109,247,248,248],[505,139,255,255,255],
    [570,104,174,97,47],[258,751,180,98,45],[520,650,182,100,42]]){
    assert.equal(davidZone(...sample),undefined)
  }
})

test('David can change race colours and undo a reset without changing his default kit',()=>{
  const start=[raceKit]
  const choice=randomRaceKit(()=>.51)
  assert.deepEqual(Object.keys(choice).sort(),Object.keys(raceKit).sort())
  assert.ok(patterns[choice.pattern])
  const changed=wardrobe(start,choice)
  const reset=wardrobe(changed,raceKit)
  assert.deepEqual(reset.at(-1),start[0])
  assert.deepEqual(wardrobe(reset,'undo').at(-1),choice)
  assert.equal(raceKit.watch,0)
})

test('The studio and career can restyle each illustrated swimmer without switching to the rig',()=>{
  for(const preset of presets){
    const model={...initial,...preset}
    assert.ok(fittings[model.avatar].face.every(Number.isFinite))
    for(const hair of options.hair.keys()){
      for(const hairColor of options.hairColor.keys()){
        assert.equal(needsMotionPreview(model,{...model,hair,hairColor,cap:0}),false)
      }
    }
    for(const key of ['build','suit','raceSuit']){
      assert.equal(needsMotionPreview(model,{...model,[key]:(model[key]+1)%options[key].length}),true)
    }
  }
})

test('David has removable race equipment and independently dyeable jammer panels',()=>{
  const model={...initial,...presets[4]}
  assert.equal(wearsJammers(model),true)
  assert.equal(options.cap[model.cap],'Sundsvall 1871')
  assert.equal(options.goggles[model.goggles],'Smaragd')
  assert.equal(model.position,1)
  assert.equal(teamFabricAt(4,405,960,1,50,123),'shirt')
  assert.equal(teamFabricAt(4,448,925,19,19,20),'shorts')
  assert.equal(teamFabricAt(4,426,963,0,177,226),'trim')
  assert.equal(teamFabricAt(4,258,751,180,98,45),undefined)
  for(const path of ['david/base.png','team/lia-base.png']){
    const png=readFileSync(new URL('../src/legends-graphics/'+path,import.meta.url))
    assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20),png[25]],[1024,1536,6])
  }
})
