import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { options } from '../shared/legends-player.js'
import { original, palette, watches, bands, patterns, randomKit, wardrobe } from '../src/legends-graphics/leo/kit.js'
import { fabricAt } from '../src/legends-graphics/leo/fabric.js'
import { lenses } from '../src/legends-graphics/leo/render.js'

test('Leo art retains the transparent pose coordinates used by the wardrobe',()=>{
  const png = readFileSync(new URL('../src/legends-graphics/leo/leo.png',import.meta.url))
  assert.equal(png.toString('ascii',1,4),'PNG')
  assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20),png[25]],[1024,1536,6])
})

test('Independent shirt, jammer and trim zones exclude skin, hair, ink and the flag',()=>{
  assert.equal(fabricAt(472,410,19,32,89),'shirt')
  assert.equal(fabricAt(500,710,12,26,88),'shirt')
  assert.equal(fabricAt(437,737,1,39,208),'shorts')
  assert.equal(fabricAt(388,287,247,247,255),'trim')
  assert.equal(fabricAt(415,878,235,237,254),'trim')
  assert.equal(fabricAt(498,140,20,47,80),undefined)
  assert.equal(fabricAt(423,644,242,176,112),undefined)
  assert.equal(fabricAt(535,361,12,66,156),undefined)
  assert.equal(fabricAt(536,343,255,255,255),undefined)
  assert.equal(fabricAt(470,725,4,5,11),undefined)
})

test('Layer changes and reset can be undone, without changing the original pose',()=>{
  const start=[original]
  const colors=wardrobe(start,{shirt:'#123456',trim:'#abcdef'})
  const gear=wardrobe(colors,{cap:8,goggles:2,watch:1,band:2})
  assert.equal(gear.at(-1).shirt,'#123456')
  assert.equal(gear.at(-1).shorts,original.shorts)
  assert.equal(wardrobe(gear,{watch:1}),gear)
  assert.deepEqual(wardrobe(wardrobe(gear,original),'undo'),gear)
  assert.deepEqual(wardrobe(gear,'undo'),colors)
  assert.deepEqual(wardrobe(colors,'undo'),start)
  assert.equal(wardrobe(start,'undo'),start)
  assert.equal(original.shirt,'#182f70')
  let history=gear
  for(let i=0;i<100;i++) history=wardrobe(history,{cap:i%12})
  assert.equal(history.length,30)
})

test('Every randomized combination references available equipment and colours',()=>{
  assert.equal(lenses.length,options.goggles.length)
  for(let i=0;i<101;i++){
    const kit=randomKit(()=>i/101)
    assert.deepEqual(Object.keys(kit).sort(),Object.keys(original).sort())
    for(const slot of ['shirt','shorts','trim','strap','cuff']) assert.ok(palette[kit[slot]])
    assert.notEqual(kit.shirt,kit.trim)
    assert.ok(patterns[kit.pattern] && watches[kit.watch] && bands[kit.band])
    for(const key of ['cap','goggles','position']) assert.ok(options[key][kit[key]])
  }
})
