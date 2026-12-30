import { defaultLevels,xpForLevel } from '../shared/legends-levels.js'
import assert from 'node:assert/strict'
import test from 'node:test'
import { availability, catalog, families, kitTier, product, settleShop, stations, tiers } from '../shared/legends-shop.js'
import { roundRules, scoreMoves, trainingAction, trainingView } from '../shared/legends-training.js'

function account(gainz={},points=1000,previous={}) {
  const week=Object.fromEntries(stations.map(a=>[a.id,{earned:a.id==='swim'?100:0}]))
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

test('Pink Nova unlocks at exactly avatar level 26 and ignores client claims and prior rewards',()=>{
  const item=product('tech-valor-pink')
  const shop=xp=>account({},item.cost,{goalBonus:{xp},levelRewards:{through:40}})
  const locked=shop(xpForLevel(26)-1)
  assert.equal(availability(locked.view(),item).missing,1)
  assert.throws(()=>locked.act({action:'gear',product:item.id,avatarLevel:26,training:90000,xp:9000}),/avatarnivå 26/)
  const ready=shop(xpForLevel(26))
  assert.equal(availability(ready.view(),item).missing,0)
  ready.buy(item.id)
})

test('all areas use career XP, the published curve and the same bonus exclusions as the profile',()=>{
  const levels={...defaultLevels,steps:defaultLevels.steps.map((row,i)=>i===1?{...row,xp:80}:row)}
  const state={gainz:{rope:100,notAMode:500},gearBonus:10,goalBonus:{xp:5},raceCredit:{xp:7,gainz:10}}
  const week=Object.fromEntries(stations.map(a=>[a.id,{earned:0}]))
  const act=training=>trainingAction({state,points:100,revision:0,week,training,levels},{action:'gear',revision:0,product:'tech-glide'})
  assert.throws(()=>act(48),/avatarnivå 3/)
  const {center}=act(50)
  assert.equal(center.avatarXp,80)
  assert.equal(center.avatarLevel,3)
  assert.equal(center.avatarLevels,levels)
})

test('All 59 products are attainable and only training equipment activates a training effect',()=>{
  assert.equal(families.length,16)
  assert.equal(catalog.filter(x=>x.cost).length,59)
  assert.equal(new Set(catalog.map(x=>x.id)).size,catalog.length)
  for(const family of families){
    let lastCost=-1
    for(const item of family.items){
      assert.ok(item.cost>lastCost)
      lastCost=item.cost
      if(!item.cost)continue
      const mode=item.mode||family.area.modes[0]
      const player=account({},item.cost,{goalBonus:{xp:xpForLevel(item.level)}})
      assert.equal(availability(player.view(),item).missing,0)
      player.buy(item.id)
      assert.equal(player.view().coins,0)
      if(family.key==='tech'){
        assert.equal(availability(player.view(),item).active,false)
        assert.deepEqual(player.view().extras,{})
        assert.deepEqual(player.view().kits,{})
        assert.deepEqual(roundRules(mode,0,item.id),roundRules(mode,0))
        assert.throws(()=>player.equip(item.id),{status:409})
        continue
      }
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

test('Legacy race bonuses use the best owned training suit without changing purchases or stats',()=>{
  const old={shopVersion:2,owned:['tech-glide','suit-2','suit-1'],cost:440,
    extras:{turn:'tech-glide',rope:'mat-1'},techStats:{'tech-glide':{used:14}}}
  const next=settleShop(old,6)
  assert.deepEqual(next,{...old,extras:{turn:'suit-2',rope:'mat-1'}})
  assert.equal(settleShop(next,7),next)
  assert.equal(old.extras.turn,'tech-glide')
  assert.deepEqual(settleShop({...old,owned:['tech-glide']},2).extras,{rope:'mat-1'})
  for(const extras of [{},{turn:'watch-1'},{turn:'suit-1'}])
    assert.deepEqual(settleShop({...old,extras},2).extras,extras)
})

test('Avatar locks apply to catalog and legacy kit purchases, even with unlimited currency',()=>{
  const rich=account({},100000,{goalBonus:{xp:xpForLevel(11)-1}})
  const best=product('dryland-4')
  assert.equal(availability(rich.view(),best).missing,1)
  assert.throws(()=>rich.buy(best.id),/avatarnivå 11/)
  assert.throws(()=>rich.act({action:'gear',mode:'jump',tier:4,gainz:{rope:800},level:8}),/avatarnivå 11/)
  assert.throws(()=>rich.equip(best.id),/äger/)
  assert.throws(()=>rich.start('rope',4),/äger/)
  assert.throws(()=>account().buy('shoes-3'),/avatarnivå 9/)
  for(const product of ['constructor','__proto__',null,[],{cost:0},'shoes-4'])assert.throws(()=>rich.buy(product))
  const ready=account({turn:3000},best.cost-1)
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
  assert.equal(player.view().coins,800)
  assert.throws(()=>player.buy('dryland-2'),/redan/)
  assert.throws(()=>player.equip('dryland-2',true))
  assert.equal(kitTier(player.view(),land),2)
  assert.equal(tiers[2].cost,200)
})

test('all 15 upgrade series cost the same whether bought directly, upgraded or filled in backwards',()=>{
  assert.deepEqual(tiers.map(t=>t.cost),[0,75,200,400,650])
  const maxed={turn:3000,squat:3000,rope:3000}
  for(const family of families.filter(f=>f.key!=='tech')){
    const items=family.items.filter(i=>i.cost)
    const highest=items.at(-1)
    for(const order of [items,[...items].reverse(),[items[0],highest,...items.slice(1,-1)]]){
      const p=account(maxed,highest.cost)
      let paid=0
      for(const item of order){
        const {price,credit,short}=availability(p.view(),item)
        assert.equal(price,Math.max(0,item.cost-paid))
        assert.equal(price+credit,item.cost)
        assert.equal(short,0)
        const {next}=p.buy(item.id)
        paid+=price
        assert.equal(next.cost,paid)
        assert.equal(next.shopVersion,2)
        assert.equal(next.shopRefund,undefined)
        assert.equal(p.view().coins,highest.cost-paid)
        assert.throws(()=>p.buy(item.id),/redan/)
      }
      assert.equal(p.view().coins,0)
      assert.deepEqual(p.view().owned,order.map(item=>item.id))
    }
  }
})

test('credit follows the best owned model, never the active item, another series or the client',()=>{
  const p=account({turn:700,rope:700},399)
  p.buy('swim-1')
  p.buy('swim-2')
  p.equip('swim-0')
  const quote=availability(p.view(),product('swim-3'))
  assert.deepEqual([quote.price,quote.short,quote.best.id],[200,1,'swim-2'])
  assert.equal(availability(p.view(),product('dryland-3')).price,400)
  assert.equal(availability(p.view(),product('cap-2')).price,110)
  assert.throws(()=>p.act({action:'gear',mode:'turn',tier:3,credit:400,shopRefund:999}),/tillräckligt/)
  const q=account({turn:700},400)
  q.buy('swim-2')
  assert.throws(()=>q.act({action:'gear',product:'swim-3',quotedPrice:0}),{status:409})
  const order=q.act({action:'gear',mode:'turn',tier:3,price:0,credit:400,shopRefund:999})
  assert.equal(order.center.coins,0)
  assert.deepEqual(order.center.owned,['swim-2','swim-3'])
  assert.throws(()=>q.act({action:'gear',product:'swim-1',revision:1}),{status:409})
})

test('legacy totals reconcile exactly once per series and retain gifts, rounds, outfits and training',()=>{
  const state={owned:['swim-1','swim-2','swim-3','strength-4','cap-1','cap-3','watch-2'],
    cost:975+1500+420+230,giftCoins:235,gameId:'career',round:{id:'run'},gainz:{turn:723},goalBonus:{xp:2000},
    kits:{swim:1},extras:{turn:'cap-1'},spent:{swim:25},reserve:{swim:5}}
  const settled=settleShop(state,9)
  const cost=400+650+400+230
  assert.deepEqual(settled,{...state,cost,shopVersion:2,shopRefund:state.cost-cost,round:{id:'run',beforeGrant:9}})
  assert.equal(settleShop(settled,10),settled)
  assert.equal(state.cost,3125)
  assert.deepEqual(state.round,{id:'run'})
  assert.equal(settleShop({...state,round:{id:'run',beforeGrant:5}},9).round.beforeGrant,5)
  for(const invalid of [{...state,cost:3000},{...state,owned:['unknown-1']},{cost:250},{...state,shopVersion:2}]){
    assert.equal(settleShop(invalid,9),invalid)
  }
  const p=account({},3000,state)
  assert.equal(p.view().coins,3000+235-cost)
  const paid=p.buy('swim-4')
  assert.equal(paid.next.cost,cost+250)
  assert.equal(paid.center.shopRefund,1445)
  assert.equal(p.view().coins,paid.center.coins)
  assert.equal(p.view().points,3000)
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
  const player=account({rope:3000},3000)
  player.buy('dryland-4')
  player.buy('band-3')
  player.start('rope',4)
  const rules=roundRules('rope',4,'band-3')
  const moves=Array(10).fill(Math.round(rules.period*rules.target))
  assert.equal(player.end(moves).result.bonus,41)
  player.start('rope',4)
  assert.equal(player.end(moves).result.bonus,0)
})
