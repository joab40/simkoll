import test from 'node:test'
import assert from 'node:assert/strict'
import { Group } from 'three'
import { haircuts, salonCuts, hairFinishes, hairColors } from '../shared/legends-hair.js'
import { initial,presets,validPlayerModel,saveOutfit,wearOutfit } from '../shared/legends-player.js'
import { expressiveModel } from '../src/legends-graphics/expression.js'
import { hairPalette } from '../src/legends-graphics/nova/materials.js'
import { hairstyle } from '../src/legends-arena/hair.js'
import { careerProgress } from '../src/legends-graphics/development.js'
import { raceSkills } from '../shared/legends-km-engine.js'

test('Salon offers each swimmer their original cut and eleven selected styles',()=>{
  for(const preset of presets){
    const choices=salonCuts(preset.hair)
    assert.equal(choices[0],preset.hair)
    assert.equal(choices.length,12)
    assert.equal(new Set(choices).size,choices.length)
    for(const id of choices)assert.ok(haircuts[id])
    for(const name of ['Backslick','Kort sidbena','Mittbena','Gymnastknut']){
      assert.ok(choices.includes(haircuts.indexOf(name)))
    }
  }
})

test('Saved hairstyles outside the selection remain valid on every swimmer',()=>{
  assert.deepEqual(haircuts.slice(0,10),['Knut','Kort','Lockigt','Långt','Snagg','Sidbena','Afro','Hästsvans','Mohikan','Två knutar'])
  assert.equal(haircuts.length,40)
  assert.equal(validPlayerModel({...initial,hairFinish:4}),false)
  for(const preset of presets){
    for(const hair of haircuts.keys()){
      const model={...initial,...preset,hair,hairColor:hair%12,hairFinish:hair%4}
      assert.equal(validPlayerModel(model),true)
    }
  }
})

test('All dyes have distinct highlight ramps and clothing slots preserve new hair',()=>{
  const base={...initial,hair:31,hairFinish:2,hairColor:11}
  for(const hairColor of hairColors.keys()){
    const tones=hairFinishes.map((_,hairFinish)=>hairPalette({hairColor,hairFinish}))
    assert.equal(new Set(tones.map(t=>t.join())).size,4)
    for(const tone of tones.flat())assert.match(tone,/^#[a-f0-9]{6}$/i)
  }
  const saved=saveOutfit(base,0)
  const worn=wearOutfit({...saved,hair:35,hairColor:6,hairFinish:3},0)
  assert.deepEqual([worn.hair,worn.hairColor,worn.hairFinish],[35,6,3])
})

test('Mood is temporary, bounded and independent of skills',()=>{
  const model={...initial,hair:19,hairFinish:1,face:{v:1,smile:4,opening:-5,mole:true}}
  const original=structuredClone(model)
  assert.equal(expressiveModel(model,'idle'),model)
  for(const mood of ['win','focus','rest']){
    const preview=expressiveModel(model,mood)
    assert.equal(validPlayerModel(preview),true)
    assert.equal(preview.face.mole,true)
    assert.deepEqual(raceSkills(careerProgress({model:preview})),raceSkills(careerProgress({model})))
  }
  assert.equal(expressiveModel(model,'win').face.smile,5)
  assert.equal(expressiveModel(model,'rest').face.opening,-5)
  assert.deepEqual(model,original)
})

test('Arena builds a single bounded indexed mesh for each haircut on both quality settings',()=>{
  for(const mobile of [true,false])for(const hair of haircuts.keys()){
    const head=new Group()
    const model={...initial,hair,hairColor:10,hairFinish:2}
    hairstyle(head,model,hairPalette(model),mobile)
    assert.equal(head.children.length,1)
    const {geometry,material}=head.children[0]
    const positions=geometry.attributes.position
    assert.ok(positions.count>0&&positions.count<(mobile?5000:10000))
    for(const attr of Object.values(geometry.attributes))assert.ok(attr.array.every(Number.isFinite))
    assert.ok(geometry.index.array.every(i=>i<positions.count))
    geometry.dispose()
    material.dispose()
  }
})
