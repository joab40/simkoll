import assert from 'node:assert/strict'
import test from 'node:test'
import { availability, catalog, families, kitTier, product, stations, tiers } from '../shared/legends-shop.js'
import { roundRules, scoreMoves, trainingAction, trainingView } from '../shared/legends-training.js'

function account(gainz={},points=1000,previous={}) {
  const week=Object.fromEntries(stations.map(a=>[a.id,{earned:100}]))
  let state={gainz,...previous},revision=0,roundId
  function act(body,now=0){
    const value=trainingAction({state,points,revision,week},{revision,...body},now,'round-'+revision)
    if(value.roundId)roundId=value.roundId
    if(value.next){state=value.next;revision++}
    return value
  }
  return {
    act, view:()=>trainingView(state,week,points,revision),
    buy:product=>act({action:'gear',product}),
    equip:(product,remove=false)=>act({action:'equip',product,remove}),
    start:(mode,tier=0)=>act({action:'round-start',mode,tier}),
    end:moves=>act({action:'round-end',roundId,moves},30000),
  }
}

test('All 48 upgrades have a unique ID, attainable level and meaningful gameplay effect',()=>{
  assert.equal(families.length,15)
  assert.equal(catalog.filter(x=>x.cost).length,48)
  assert.equal(new Set(catalog.map(x=>x.id)).size,catalog.length)
  for(const family of families){
    let lastCost=-1
    for(const item of family.items){
      assert.ok(item.cost>lastCost)
      lastCost=item.cost
      if(!item.cost)continue
      const mode=item.mode||family.area.modes[0]
      const player=account({[mode]:(item.level-1)*100},item.cost)
      assert.equal(availability(player.view(),item).missing,0)
      player.buy(item.id)
      assert.equal(player.view().coins,0)
      assert.equal(availability(player.view(),item).active,true)
      const tier=item.tier??0
      const rules=roundRules(mode,tier,item.id),basic=roundRules(mode,0)
      assert.ok(rules.period!==basic.period||rules.shields||rules.window>basic.window||rules.bonus)
      assert.ok(rules.target+rules.window<=1)
      player.start(mode,tier)
      const result=player.end(Array(rules.count).fill(Math.round(rules.target*rules.period))).result
      assert.equal(result.score,100*rules.count)
      assert.equal(result.bonus,rules.bonus)
    }
  }
})

test('Station locks apply to catalog and legacy kit purchases, even with unlimited currency',()=>{
  const rich=account({turn:9900,rope:599,core:100},100000)
  const best=product('dryland-4')
  assert.equal(availability(rich.view(),best).missing,1)
  assert.throws(()=>rich.buy(best.id),/nivå 8/)
  assert.throws(()=>rich.act({action:'gear',mode:'jump',tier:4,gainz:{rope:800},level:8}),/nivå 8/)
  assert.throws(()=>rich.equip(best.id),/äger/)
  assert.throws(()=>rich.start('rope',4),/äger/)
  assert.throws(()=>rich.buy('shoes-3'),/nivå 4/)
  for(const product of ['constructor','__proto__',null,[],{cost:0},'shoes-4'])assert.throws(()=>rich.buy(product))
  const ready=account({rope:500,core:150,jump:50},1499)
  assert.equal(availability(ready.view(),best).short,1)
  assert.throws(()=>ready.buy(best.id),/tillräckligt/)
  assert.equal(rich.view().coins,100000)
})

test('A legacy purchase stays usable below the unlock level, switching kits costs nothing',()=>{
  const player=account({},1000,{owned:['dryland-2'],cost:250})
  const land=stations.find(a=>a.id==='dryland')
  assert.equal(kitTier(player.view(),land),2)
  player.start('rope',2)
  player.equip('dryland-0')
  assert.equal(kitTier(player.view(),land),0)
  player.equip('dryland-2')
  assert.equal(player.view().coins,750)
  assert.throws(()=>player.buy('dryland-2'),/redan/)
  assert.throws(()=>player.equip('dryland-2',true))
  assert.equal(kitTier(player.view(),land),2)
  assert.equal(tiers[2].cost,250)
})

test('Only the accessory equipped for the exercise at round start is used, even on a retry',()=>{
  const player=account()
  player.buy('shoes-1')
  player.buy('wraps-1')
  assert.deepEqual(player.view().extras,{squat:'shoes-1',bench:'wraps-1'})
  player.start('squat')
  player.buy('belt-1')
  assert.equal(player.view().extras.squat,'belt-1')
  const moves=[null,0,0,1540,1540]
  const {result}=player.end(moves)
  assert.equal(result.saves,1)
  assert.equal(result.score,250)
  assert.equal(result.hits,3)
  assert.equal(result.energy,80)
  assert.equal(result.bonus,0)
  assert.deepEqual(player.end(moves).result,result)
  assert.equal(player.view().gainz.squat,80)
  player.equip('shoes-1')
  player.equip('shoes-1',true)
  assert.deepEqual(player.view().extras,{bench:'wraps-1'})
  assert.equal(player.view().coins,855)
  assert.equal(roundRules('bench',0,'shoes-3').shields,0)
  assert.equal(scoreMoves(roundRules('squat',0,'shoes-3'),[0,0,null,0,0]).saves,3)
})

test('Accessory and station bonuses combine only with energy and hits',()=>{
  const player=account({rope:700},3000)
  player.buy('dryland-4')
  player.buy('band-3')
  player.start('rope',4)
  const rules=roundRules('rope',4,'band-3')
  const moves=Array(10).fill(Math.round(rules.period*rules.target))
  assert.equal(player.end(moves).result.bonus,41)
  player.start('rope',4)
  assert.equal(player.end(moves).result.bonus,0)
})
