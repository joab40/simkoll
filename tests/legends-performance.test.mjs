import test from 'node:test'
import assert from 'node:assert/strict'
import { gameReads, gameTimings } from '../src/legends-session.js'
import { stillCache, drawQueue, figureDensity } from '../src/legends-stills.js'
import { beginDatabaseRead, timeLegends } from '../server/legends-timing.js'

process.env.SUPABASE_URL='https://timing.invalid'
process.env.SUPABASE_SECRET_KEY='fixture'
process.env.COACH_SESSION_SECRET='legends'
process.env.SIMKOLL_SWIMMER_CODE='swim'
const { cleanBatch, summarize }=await import('../server/legends-performance.js')
const { createCoachToken }=await import('../server/coach-auth.js')
const { default:handler }=await import('../api/points.js')

test('a game shares pending and fresh reads, bypassing on refresh, day, writes and session changes',async()=>{
  let t=Date.parse('2026-07-01T21:59:55Z'), calls=0
  const hits=[]
  const send=async()=>({count:++calls})
  const make=()=>gameReads(send,'a',key=>hits.push(key),()=>t)
  const {save,clear}=make()
  const read={gameId:'a',action:'challenge-badge'}
  const values=await Promise.all([save(read),save(read)])
  assert.deepEqual(values,[{count:1},{count:1}])
  assert.equal((await save(read)).count,1)
  t+=6000
  assert.equal((await save(read)).count,2)
  assert.equal((await save(read,{fresh:true})).count,3)
  t+=15000
  assert.equal((await save(read)).count,4)
  clear()
  assert.equal((await save(read)).count,5)
  await save({action:'gear'})
  await save({action:'gear'})
  assert.equal((await save(read)).count,8)
  assert.equal((await make().save(read)).count,9)
  assert.equal((await save({...read,gameId:'b'})).count,10)
  assert.deepEqual(hits,['challenge-badge','challenge-badge'])
})

test('quick club visits refresh the roster and reuse home data until a change',async()=>{
  const calls=[]
  const {save}=gameReads(async ({action})=>{
    calls.push(action)
    return action==='club-news'?{items:[]}:{}
  },'a',()=>{})
  const news={action:'club-news',gameId:'a',preview:true}
  await save(news)
  for(const action of ['world-open','world-presence','club-open','club-open']){
    await save({action,gameId:'a'})
    await save(news)
  }
  await save({action:'gear',gameId:'a'})
  await save(news)
  assert.deepEqual(calls,['club-news','world-open','world-presence','club-open','club-open','gear','club-news'])
})

test('old, failed and incomplete results cannot poison later snapshots',async()=>{
  const read={gameId:'a',action:'development',home:true}
  let resume,n=0
  const {save}=gameReads(async body=>{
    if(body.action==='round-end')return {}
    n++
    if(n===1)return new Promise(resolve=>{resume=resolve})
    if(n===2)throw new Error('offline')
    return {development:{now:{n},energyUnavailable:n===3}}
  },'a',()=>{})
  const slow=save(read)
  await save({action:'round-end'})
  await assert.rejects(save(read),/offline/)
  assert.equal((await save(read)).development.now.n,3)
  assert.equal((await save(read)).development.now.n,4)
  resume({development:{now:{n:1}}})
  await slow
  assert.equal((await save(read)).development.now.n,4)
})

test('overlapping database waits count once and remain isolated between HTTP requests',async()=>{
  const measure=async offset=>{
    let time=0,header
    await timeLegends({setHeader(k,v){assert.equal(k,'Server-Timing');header=v}},async()=>{
      const a=beginDatabaseRead()
      time+=5
      await Promise.resolve()
      const b=beginDatabaseRead()
      time+=7;a()
      time+=offset;b()
      time+=100
      const c=beginDatabaseRead()
      time+=4;c()
    },()=>time)
    return header
  }
  assert.deepEqual(await Promise.all([measure(1),measure(30)]),['legends-db;dur=17','legends-db;dur=46'])
  assert.equal(beginDatabaseRead(),undefined)
})

test('batching omits hidden time and cancelled views, ignores upload failures and only reports a view once',async()=>{
  let time=0
  const sent=[]
  const timing=gameTimings(async data=>{sent.push(data);throw Error('offline')},'mobile',()=>time)
  timing.visible(true)
  const stale=timing.start('play')
  timing.visible(false);timing.visible(true);stale()
  timing.navigate('training');timing.navigate('club')
  time+=30
  timing.ready('training');timing.ready('club');timing.ready('club')
  const result=await timing.read('card',report=>{report('legends-db;dur=25');time+=60;return 5})
  assert.equal(result,5)
  timing.hit('development')
  await assert.rejects(timing.read('player',()=>{throw new Error('private error')}))
  timing.flush()
  await Promise.resolve()
  assert.deepEqual(sent,[{action:'performance-samples',device:'mobile',samples:[
    {key:'club',ms:30,status:'ok'},{key:'card',ms:60,status:'ok',db:25},
    {key:'development',ms:0,status:'cache'},{key:'player',ms:0,status:'error'},
  ]}])
})

test('performance desk separates cache hits, failures and mobile P90 from network medians',()=>{
  const ok={key:'card',status:'ok',ms:50}
  const batches=[
    {details:{device:'mobile',samples:[...Array.from({length:10},(_,i)=>({...ok,ms:10+i,db:i})),
      {...ok,status:'error'},{...ok,status:'cache'}]}},
    {details:{device:'desktop',samples:[ok]}},
  ]
  assert.deepEqual(summarize(batches,'mobile'),[{key:'card',count:10,errors:1,hits:1,median:14,p90:18,db:4}])
  assert.equal(summarize(batches,'desktop')[0].db,null)
  assert.equal(summarize(batches,'all')[0].count,11)
  for(const samples of [[],[null],[{...ok,ms:-1}],[{...ok,db:1e10}],[{...ok,key:'constructor'}],Array(21).fill(ok)]){
    assert.throws(()=>cleanBatch({device:'mobile',samples}),{status:400})
  }
})

test('only the right beta account can submit, and only Legends coaches see the aggregate',async t=>{
  const id='10000000-0000-4000-8000-111111111111'
  const coach=createCoachToken({id,role:'coach'})
  const logs=[]
  let assigned=false,beta=false
  t.mock.method(globalThis,'fetch',async(input,opts)=>{
    const url=new URL(input)
    const table=url.pathname.split('/').pop()
    if(table==='audit_logs'){
      if(opts.method==='POST'){
        logs.push(JSON.parse(opts.body))
        return new Response(null,{status:204})
      }
      assert.equal(url.searchParams.get('event_type'),'eq.legends_performance')
      assert.equal(url.searchParams.get('select'),'details')
      return Response.json(logs)
    }
    const rows={
      app_settings:[{setting_key:'module_swim_legends',setting_value:{scope:'groups',groupIds:['junior']}},
        {setting_key:'swim_legends_beta',setting_value:{groupId:beta?'junior':null}}],
      training_groups:[{id:'junior'}],profiles:[{id,training_group:'junior',terms_accepted_at:'2026-01-01'}],
      profile_sessions:[{profile_id:id}],coach_accounts:[{id,navigation_assignment:{coach:{legends:assigned}}}],
    }
    return Response.json(rows[table]||[])
  })
  async function call(code,body,player){
    const res={headers:{},setHeader(k,v){this.headers[k]=v},status(n){this.code=n;return this},json(d){this.data=d}}
    await handler({method:'POST',query:{legends:'true',player},body,
      headers:{'x-simkoll-code':code,cookie:'simkoll_session=test','x-forwarded-for':'10.0.0.1'}},res)
    return res
  }
  const sample={key:'play',status:'ok',ms:500}
  const batch={action:'performance-samples',device:'mobile',samples:[{...sample,private:'chat'}],nickname:'private'}
  const report={action:'performance-report'}
  assert.equal((await call('swim',batch,id)).code,403)
  beta=true
  assert.equal((await call('swim',batch,'other')).code,403)
  assert.equal((await call('swim',report,id)).code,403)
  assert.equal((await call('swim',batch,id)).code,200)
  assert.deepEqual(logs,[{event_type:'legends_performance',details:{device:'mobile',samples:[sample]}}])
  assert.equal((await call(coach,report)).code,403)
  assigned=true
  const result=await call(coach,report)
  assert.equal(result.code,200)
  assert.match(result.headers['Server-Timing'],/^legends-db;dur=\d+$/)
  assert.deepEqual(result.data,{capped:false,rows:[{key:'play',count:1,errors:0,hits:0,median:500,p90:500,db:null}]})
})

test('avatar surfaces keep a bounded LRU, cancel offscreen work and cap output pixels',()=>{
  const make=()=>({width:10,height:10,getContext:()=>({drawImage(){},clearRect(){}})})
  const cache=stillCache(200,make),canvas=make()
  cache.put('a',canvas);cache.put('b',canvas)
  assert.ok(cache.draw('a',canvas))
  cache.put('c',canvas)
  assert.ok(!cache.draw('b',canvas))
  const steps=[],draw=drawQueue(fn=>steps.push(fn)),painted=[]
  draw(()=>painted.push(1))
  const cancel=draw(()=>painted.push(2))
  draw(()=>painted.push(3))
  cancel()
  assert.equal(steps.length,1)
  steps.shift()()
  assert.deepEqual(painted,[1])
  steps.shift()()
  assert.deepEqual(painted,[1,3])
  assert.equal(figureDensity(200,300,3),2)
  assert.ok(figureDensity(440,600,3)**2*440*600<=600001)
})
