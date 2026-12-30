import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {randomUUID} from 'node:crypto'
import {cupPath,ghosts} from '../shared/legends-norrland.js'
import {cupSquad,rosterProblem,cupRace,cupReplay,relaySplits,startingFour,suggestedFour,trainExchanges,cupStandings,exchanges} from '../shared/legends-cup.js'
import {initial,presets} from '../shared/legends-player.js'
import {raceFromHeat} from '../src/legends-arena/race.js'
import {memoryProposal} from '../shared/legends-curiosity.js'
import {dayStories} from '../src/legends-day.js'
import {recall} from '../server/legends-recall.js'
import {shareFavorites,changeFavorites,friendship,sceneLines,validFavorites} from '../server/legends-favorites.js'

const people=[0,0,2,2,1,1,3,3].map((avatar,i)=>({id:randomUUID(),nickname:'Sim '+i,level:80,
  group:i<4?'swart':'junior',beta:true,model:{...initial,...presets[avatar]}}))
const ids=people.map(p=>p.id),me=ids[0]
const context={me,people,date:'2026-12-29',random:()=>.5}
const team={id:'team',name:'Örnar',category:'Mixed',color:1,crest:2,members:ids,results:[],stats:{},revision:1}
const race={stroke:'freestyle',mode:'direct',opponent:'umea',ids:[me,...ids.slice(4,7)]}

test('All 75 Norrland references have a matching replay clock across 16 lengths and four swimmers',()=>{
  let count=0
  for(const [category,sizes] of [['Dam',[17,17]],['Herr',[10,9]],['Mixed',[11,11]]]){
    for(const [index,stroke] of ['freestyle','medley'].entries()){
      const field=ghosts(category,stroke),path=cupPath(field)
      assert.equal(field.length,sizes[index])
      assert.equal(path[4].total,field[0].total)
      assert.ok(path.slice(1).every((g,i)=>g.total<path[i].total))
      const members=category==='Mixed'?race.ids:category==='Dam'?ids.slice(0,4):ids.slice(4)
      const t={...team,members,category}
      for(const ghost of field){
        const {results}=cupRace(t,{...race,opponent:ghost.id,stroke,ids:members},{...context,me:members[0]})
        const [result]=results
        const {meet,people:players}=cupReplay(t,result,people)
        const event=meet.events[0]
        const lanes=meet.heats[0].entries.map(r=>({...r,swimmers:event.teams[r.id].ids.flatMap(id=>Array(4).fill(players.find(p=>p.id===id)))}))
        const arena=raceFromHeat({lanes,event,pool:25,laneCount:4})
        assert.equal(arena.swimmers[1].legs.length,4)
        for(const lane of lanes){
          const legs=relaySplits(lane)
          assert.equal(legs.length,4)
          assert.equal(legs.at(-1).clock,lane.total)
          assert.equal(legs.reduce((sum,l)=>sum+l.split,0),lane.total)
          legs.forEach(({reaction,split,laps,clock},i)=>{
            assert.equal(reaction,lane.reactions[i])
            assert.equal(laps.length,4)
            assert.equal(laps[3].elapsed,split)
            assert.equal(clock,lane.times.slice(0,4*i+4).reduce((a,b)=>a+b))
            laps.forEach((lap,j)=>assert.equal(lap.elapsed,lane.times.slice(i*4,i*4+j+1).reduce((a,b)=>a+b)))
          })
        }
        assert.equal(lanes[1].times.length,16)
        assert.equal(lanes[1].times.reduce((x,y)=>x+y),ghost.total)
        assert.equal(lanes[1].total,ghost.total)
        assert.match(ghost.source,/^[SBE]$/)
        assert.doesNotMatch(JSON.stringify(players),/skills|profileId|friends|outfits/)
        count++
      }
    }
  }
  assert.equal(count,75)
  assert.equal(ghosts('Herr','medley').some(p=>p.id==='harnosand'),false)
  assert.equal(ghosts('Mixed','medley')[0].total,25600)
  assert.equal(ghosts('Dam','freestyle')[0].name,'Njurunda SS')
})

test('Only show a race initiator who is still a visible team member',()=>{
  const [result]=cupRace(team,{...race,startedBy:me},{...context,me:ids[1]}).results
  assert.equal(cupReplay(team,result,people).startedBy,people[1].nickname)
  assert.equal(cupReplay(team,result,people.filter(p=>p.id!==ids[1])).startedBy,undefined)
  assert.equal(cupReplay({...team,members:race.ids},result,people).startedBy,undefined)
  assert.equal(cupReplay(team,{...result,startedBy:undefined},people).startedBy,undefined)
})

test('Reserves, class, visibility, captain rights and 1+3 in either direction',()=>{
  assert.equal(cupSquad(null,team,context).members.length,8)
  assert.equal(rosterProblem('Mixed',race.ids,people),'')
  assert.equal(rosterProblem('Mixed',[...ids.slice(0,3),ids[4]],people),'')
  assert.equal(startingFour(team,people,'medley')[3],ids[4])
  assert.throws(()=>cupSquad(team,team,{...context,me:ids[1]}),/kapten/)
  assert.throws(()=>cupSquad(null,{...team,members:ids.slice(0,3)},context),/4–8/)
  assert.throws(()=>cupRace(team,{...race,ids:ids.slice(0,4)},context),/Mixed/)
  assert.throws(()=>cupRace(team,{...race,ids:[me,me,ids[2],ids[4]]},context),/olika/)
  assert.throws(()=>cupRace(team,race,{...context,people:people.map(p=>({...p,beta:false}))}),/gruppgränsen/)
  assert.throws(()=>cupRace(team,race,{...context,me:'other'}),/tillhör/)
  assert.throws(()=>cupRace(team,{...race,opponent:'burea'},context),/saknar/)
  assert.equal(suggestedFour(me,people,'Mixed'),undefined)
  const friends=people.map((p,i)=>({...p,talks:i===2?3:0}))
  const four=suggestedFour(me,friends,'Mixed')
  assert.ok(four.includes(ids[2]))
  assert.equal(rosterProblem('Mixed',four,people),'')
  friends[2].mixed=true
  assert.equal(suggestedFour(me,friends,'Mixed'),undefined)
})

test('Only victories on the current cup step progress. Direct starts retain PB and eight replays per event',()=>{
  assert.throws(()=>cupRace(team,{...race,mode:'cup'},context),/ändrats/)
  const stage=cupPath(ghosts('Mixed','freestyle'))[0]
  const input={...race,mode:'cup',opponent:stage.id}
  const a=cupRace(team,{...input,total:1,stats:{round:5}},context)
  const frozen=cupReplay({...team,name:'Nytt namn'},a.results[0],people)
  assert.equal(frozen.meet.events[0].teams[0].name,team.name)
  assert.equal(frozen.medal,'Brons')
  assert.equal(a.stats.freestyle.round,1)
  assert.ok(a.stats.freestyle.best>1)
  assert.throws(()=>cupRace({...team,...a},input,context),/ändrats/)
  let t={...team,...a}
  for(let i=0;i<11;i++)t={...t,...cupRace(t,race,context),revision:t.revision+1}
  assert.equal(t.results.length,8)
  assert.equal(t.stats.freestyle.round,1)
  assert.equal(t.stats.freestyle.starts,12)
  const b=cupRace(t,{...race,stroke:'medley'},context)
  assert.equal(b.results.length,9)
  assert.equal(b.stats.medley.round,0)
})

test('Three timed handoffs improve once a day across both events without moving the start or old records',()=>{
  let t=team
  const baseline=cupRace(team,race,context)
  const first=baseline.results[0].entries[0]
  assert.deepEqual(first.reactions.slice(1),[60,60,60])
  assert.throws(()=>trainExchanges(t,{...context,me:'outsider'}),/tillhör/)
  for(let n=1;n<=8;n++){
    const current={...context,date:'2026-12-0'+n}
    t={...t,...trainExchanges(t,current)}
    if(n===4)assert.equal(exchanges(t).time,40)
    assert.throws(()=>trainExchanges(t,{...current,me:ids[1]}),/redan/)
    for(const stroke of ['freestyle','medley']){
      const test={...race,stroke}
      const original=cupRace(team,test,context).results[0].entries[0]
      const entry=cupRace(t,test,context).results[0].entries[0]
      assert.deepEqual(entry.reactions,[original.reactions[0],...Array(3).fill(60-5*n)])
      assert.equal(original.total-entry.total,n*15)
      assert.equal(entry.total,entry.times.reduce((a,b)=>a+b,0))
    }
  }
  assert.equal(exchanges(t).time,20)
  assert.equal(t.stats.freestyle,undefined)
  assert.deepEqual(first.reactions.slice(1),[60,60,60])
})

test('Only the four starters build spirit. A rare lift affects exactly one leg and is frozen in the replay',()=>{
  const simulate=(random,visits)=>cupRace(team,{...race,spirit:{gain:9999},visits:999},{...context,random,visits}).results[0]
  const plain=simulate(()=>0)
  assert.deepEqual(plain.spirit,{chance:0})
  const boosted=simulate(()=>0,(a,b)=>{assert.ok(race.ids.includes(a)&&race.ids.includes(b));return 99})
  assert.deepEqual(boosted.spirit,{chance:20,leg:0,gain:100})
  assert.equal(plain.entries[0].total-boosted.entries[0].total,100)
  assert.deepEqual(plain.entries[0].times.slice(4),boosted.entries[0].times.slice(4))
  assert.deepEqual(cupReplay(team,boosted,people).spirit,boosted.spirit)
  assert.deepEqual(simulate(()=>.5,()=>1).spirit,{chance:7})
})

test('The scoreboard ranks completed PBs by class and event, supports ties and races the saved target',()=>{
  const rival={...team,id:'other',stats:{freestyle:{best:23300}}}
  const wrong={...rival,id:'girls',category:'Dam'}
  const before=cupStandings(team,[rival,wrong],'freestyle')
  assert.equal(before.filter(r=>r.avatar).length,1)
  assert.equal(before[0].rank,before[1].rank)
  assert.equal(before[2].rank,3)
  assert.equal(cupStandings(team,[rival],'medley').some(r=>r.avatar),false)
  const attempt={...race,opponent:'team-other',target:23300}
  assert.throws(()=>cupRace(team,attempt,context),/saknar/)
  assert.throws(()=>cupRace(team,{...attempt,target:99999},{...context,rival}),/ändrats/)
  const raced=cupRace(team,attempt,{...context,rival})
  assert.equal(raced.results[0].entries[1].total,23300)
  const ranked=cupStandings({...team,...raced},[rival],'freestyle')
  assert.equal(ranked.find(r=>r.own).total,raced.results[0].entries[0].total)
  assert.equal(ranked.find(r=>r.own).rank,ranked.filter(r=>r.total<raced.stats.freestyle.best).length+1)
})

test('Min dag remembers the actual starters, with no rival, club keys or other swimmer data',async t=>{
  process.env.SUPABASE_URL='https://cup.invalid'
  process.env.SUPABASE_SECRET_KEY='cup-fixture'
  const {cupDay}=await import('../server/legends-cup.js')
  const {results}=cupRace(team,race,{...context,visits:()=>3,random:()=>0})
  t.mock.method(globalThis,'fetch',async resource=>{
    const params=new URL(resource).searchParams
    assert.equal(params.get('select'),'results')
    assert.match(params.get('members'),/^cs/)
    assert.equal(params.get('results').slice(0,3),'cs.')
    return Response.json([{results}])
  })
  const cup=await cupDay(me,context.date)
  assert.equal(cup.leg,1)
  assert.equal(cup.mine,true)
  assert.match(dayStories({cup})[0].detail,/Jag fick extra fart.*1,00 s/)
  const mate=await cupDay(race.ids[2],context.date)
  assert.equal(mate.mine,false)
  assert.match(dayStories({cup:mate})[0].text,/sträcka 3/)
  assert.doesNotMatch(JSON.stringify(mate),/ghost|Umeå|nickname|ids/)
  assert.equal(await cupDay(ids[1],context.date),undefined)
  assert.equal(await cupDay(me,'2026-12-30'),undefined)
})

test('Nickname stays private, favorites move one per encounter, chat counts and cup hints are local',()=>{
  const friends=[],lessons=[]
  for(const [phrase,key,value] of [['Kalla mig Jo','swimmer','Jo'],['Jag heter Johan','swimmer','Johan'],
    ['Din favoritfärg är rosa','color','rosa'],['Ditt favoritgodis är lakrits','candy','lakrits']]){
    assert.deepEqual(memoryProposal(phrase),{key,value})
  }
  assert.equal(validFavorites({swimmer:'Jo'}),false)
  assert.equal(recall('Vad heter jag?',['avatar'],{swimmer:'Jo'},{friends,lessons}).reply.avatar,'Min simmare heter Jo!')
  const event={id:'scene',pair:[me,ids[1]],lines:[]}
  const visit=s=>shareFavorites(s,event)
  const initial=visit({config:'x',events:[event]})
  assert.equal(friendship(initial,me,ids[1]).visits,1)
  let state=visit(changeFavorites(initial,ids[1],{color:'turkos',candy:'lakrits'}))
  assert.deepEqual(friendship(state,me,ids[1]).likes,{color:'turkos'})
  assert.match(sceneLines(state,state.events[0]).join(' '),/turkos/)
  state=visit(state)
  friends.push({name:'Sam',...friendship(state,me,ids[1])})
  assert.match(recall('Vad har Sam för favoritgodis?',['avatar'],{},{friends,lessons}).reply.avatar,/lakrits/)
  assert.equal(dayStories({cupFriend:'Sam'})[0].drill.options.panel,'cup')
})

test('SQL 218 enforces independent mixed and single slots at write time, and releases them on departure',
  {skip:!process.env.SIMKOLL_PGLITE_MODULE},async t=>{
  const {PGlite}=await import(process.env.SIMKOLL_PGLITE_MODULE)
  const db=new PGlite()
  t.after(()=>db.close())
  await db.exec("create role anon; create role authenticated; create role service_role bypassrls; create table swim_legends_players(club_key uuid primary key,club_group text)")
  const migration=await readFile(new URL('../supabase/migrations/218_swim_legends_cup.sql',import.meta.url),'utf8')
  await db.exec(migration)
  await db.exec(migration)
  await db.query("insert into swim_legends_players select unnest($1::uuid[]),'junior'",[ids])
  await db.exec('set role service_role')
  const insert=(category,members)=>db.query("insert into swim_legends_cup_teams(name,category,color,crest,members) values ('Team',$1,0,0,$2) returning id",[category,members])
  await insert('Mixed',ids)
  await insert('Dam',ids.slice(0,4))
  await assert.rejects(insert('Mixed',ids.slice(4)),{code:'23505'})
  await assert.rejects(insert('Herr',[...ids.slice(4),me]),{code:'23505'})
  const read=async q=>(await db.query(q)).rows
  assert.equal((await read('select * from swim_legends_cup_slots')).length,12)
  await db.exec('reset role')
  await db.query('update swim_legends_players set club_group=null where club_key=$1',[me])
  assert.equal((await read('select * from swim_legends_cup_slots')).length,10)
  await db.exec('delete from swim_legends_players')
  assert.equal((await read('select * from swim_legends_cup_teams')).length,0)
  assert.equal((await read('select * from swim_legends_cup_slots')).length,0)
})
