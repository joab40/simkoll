import test from 'node:test'
import assert from 'node:assert/strict'
import { createApiRequest } from '../src/api-request.js'

process.env.SIMKOLL_COACH_CODE = 'coach-fixture'
process.env.SIMKOLL_SWIMMER_CODE = 'swimmer-fixture'
process.env.SUPABASE_URL = 'https://test.invalid'
process.env.SUPABASE_SECRET_KEY = 'fixture'
process.env.OPENAI_API_KEY = 'fixture'
const {default:handler} = await import('../api/community.js')
const {loadInfoChannel} = await import('../server/community-channels.js')
const {decodeInfoImages} = await import('../server/coach-info-images.js')
const profile = {id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',training_group:'svart'}
const settings = {openChat:{enabled:true}}
// Minimal segment headers for the server checks. No personal images.
const jpeg = Buffer.from([255,216,255,192,0,11,8,0,10,0,12,1,1,17,0,255,218,0,8,1,1,0,0,63,0,...Array(100).fill(1),255,217])
const data = bytes => 'data:image/jpeg;base64,'+bytes.toString('base64')
const image = data(jpeg)
const post = {action:'open-chat-message', targetGroups:['svart'], images:[image,image]}
const request = async ({coach=true,body,query={}}={})=>{
  const res = {headers:{},setHeader(k,v){this.headers[k]=v},status(code){this.code=code;return this},json(value){this.value=value},end(value){this.value=value}}
  await handler({method:body?'POST':'GET',headers:{'x-simkoll-code':coach?'coach-fixture':'swimmer-fixture',cookie:'simkoll_session=demo'},body,query},res)
  return res
}
function mock(t) {
  const state={files:new Map(), row:null, viewer:{...profile}, reads:0, moderation:[]}
  t.mock.method(globalThis,'fetch',async (url,options={})=>{
    const {pathname}=new URL(url)
    if (pathname==='/v1/moderations') {
      state.moderation.push(JSON.parse(options.body).input)
      return Response.json({results:[{flagged:false}]})
    }
    if (pathname==='/storage/v1/bucket/coach-info-images') return Response.json({public:!!state.public})
    if (pathname.startsWith('/storage/v1/object/coach-info-images')) {
      const key=pathname.split('coach-info-images/')[1]
      if (options.method==='DELETE') {
        for(const path of JSON.parse(options.body).prefixes) state.files.delete(path)
        return Response.json([])
      }
      if(options.method==='POST') {
        if(state.failUpload && key.endsWith('1.jpg')) return new Response(null,{status:500})
        state.files.set(key,options.body)
        return Response.json({})
      }
      state.reads++
      return new Response(state.files.get(key))
    }
    if(pathname.endsWith('/app_settings')) return Response.json([{setting_value:settings,chat:{enabled:!state.disabled}}])
    if(pathname.endsWith('/profile_sessions')) return Response.json([{profile_id:profile.id}])
    if(pathname.endsWith('/profiles')) return Response.json([state.viewer])
    if(pathname.endsWith('/training_groups')) return Response.json([{id:'svart'}])
    if(pathname.endsWith('/open_chat_messages')) {
      if(options.method==='POST') {
        if(state.failInsert) return new Response(null,{status:400})
        state.row={...JSON.parse(options.body),created_at:new Date().toISOString()}
      }
      if(options.method==='PATCH') Object.assign(state.row, JSON.parse(options.body))
      return Response.json([state.row])
    }
    return Response.json([])
  })
  return state
}

test('coach images follow the message audience, are fetched separately and removed with it',async t=>{
  const state=mock(t)
  const sent=await request({body:post})
  assert.equal(sent.code,201)
  assert.equal(sent.value.message.content,'📷 2 bilder')
  assert.equal(sent.value.message.imageCount,2)
  assert.equal(state.files.size,2)
  assert.deepEqual(state.row.target_groups,['svart'])
  assert.deepEqual(state.moderation,[])
  const channel=await loadInfoChannel(settings,'swimmer',profile,async path=>Response.json(path.startsWith('open_chat_messages?')?[state.row]:[]))
  assert.equal(channel.openChat.messages[0].imageCount,2)
  assert.doesNotMatch(JSON.stringify([channel,sent.value,state.row]),/base64|\.jpg/)
  const query={infoImage:state.row.id,index:'1'}
  const read=()=>request({coach:false,query})
  const allowed=await read()
  assert.equal(allowed.code,200)
  assert.equal(allowed.headers['Content-Type'],'image/jpeg')
  assert.match(allowed.headers['Cache-Control'],/no-store/)
  assert.deepEqual(allowed.value,jpeg)
  for(const group of ['orange',null]) {
    state.viewer.training_group=group
    assert.equal((await read()).code,404)
  }
  state.viewer.training_group='svart'
  state.disabled=true
  assert.equal((await read()).code,404)
  state.disabled=false
  for(const index of ['2','../0','-1','']) assert.equal((await request({query:{...query,index}})).code,404)
  assert.equal(state.reads,1)
  assert.equal((await request({query})).code,200)
  assert.equal((await request({body:{action:'delete-open-chat-message',id:state.row.id}})).code,200)
  assert.equal(state.files.size,0)
  assert.equal((await read()).code,404)
  assert.equal(state.reads,2)
})

test('only coaches can attach, captions are moderated separately, invalid uploads never publish',async t=>{
  const state=mock(t)
  assert.equal((await request({coach:false,body:post})).code,403)
  const oversized=Buffer.from(jpeg)
  oversized.writeUInt16BE(6000,7)
  for(const images of [null,[image,image,image,image],[data(oversized)],['https://example.invalid'],[data(Buffer.alloc(100))],[image.slice(0,-4)]]) {
    assert.throws(()=>decodeInfoImages(images))
    assert.equal((await request({body:{...post,images}})).code,400)
  }
  assert.equal((await request({body:{...post,targetGroups:['unknown']}})).code,400)
  for (const flag of ['public','failUpload','failInsert']) {
    state[flag]=true
    assert.equal((await request({body:post})).code,503)
    assert.equal(state.row,null)
    assert.equal(state.files.size,0)
    state[flag]=false
  }
  assert.equal((await request({body:{...post,content:'Grenordning'}})).code,201)
  assert.deepEqual(state.moderation,['Grenordning'])
})

test('binary image requests keep authentication and parse errors as JSON',async()=>{
  const api=createApiRequest({fetcher:async(url,options)=>{
    assert.equal(options.headers['x-simkoll-code'],'demo')
    return url==='image' ? new Response(jpeg,{headers:{'Content-Type':'image/jpeg'}}) : Response.json({error:'Saknas'},{status:404})
  }})
  const blob=await api('image','demo',{responseType:'blob'})
  assert.equal(blob.type,'image/jpeg')
  assert.equal(blob.size,jpeg.length)
  await assert.rejects(api('missing','demo',{responseType:'blob'}),/Saknas/)
})
