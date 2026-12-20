import test from 'node:test'
import {readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
import { createApiRequest } from '../src/api-request.js'

process.env.SIMKOLL_COACH_CODE = 'coach-fixture'
process.env.SIMKOLL_SWIMMER_CODE = 'swimmer-fixture'
process.env.SUPABASE_URL = 'https://test.invalid'
process.env.SUPABASE_SECRET_KEY = 'fixture'
process.env.OPENAI_API_KEY = 'fixture'
const {default:handler} = await import('../api/community.js')
const {loadInfoChannel} = await import('../server/community-channels.js')
const {decodeInfoImages,cleanExpiredInfoUploads} = await import('../server/coach-info-images.js')
const profile = {id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',training_group:'svart'}
const settings = {openChat:{enabled:true}}
// Minimal segment headers for the server checks. No personal images.
const jpeg = Buffer.from([255,216,255,192,0,11,8,0,10,0,12,1,1,17,0,255,218,0,8,1,1,0,0,63,0,...Array(100).fill(1),255,217])
const data = bytes => 'data:image/jpeg;base64,'+bytes.toString('base64')
const image = data(jpeg)
const post = {action:'open-chat-message', targetGroups:['svart'], images:[image,image]}
const request = async ({coach=true,body,query={},headers={}}={})=>{
  const res = {headers:{},setHeader(k,v){this.headers[k]=v},status(code){this.code=code;return this},json(value){this.value=value},end(value){this.value=value}}
  await handler({method:body?'POST':'GET',headers:{'x-simkoll-code':coach?'coach-fixture':'swimmer-fixture',cookie:'simkoll_session=demo',...headers},body,query},res)
  return res
}
function mock(t) {
  const state={files:new Map(), row:null, viewer:{...profile}, reads:0, moderation:[]}
  t.mock.method(globalThis,'fetch',async (url,options={})=>{
    const {pathname,searchParams}=new URL(url)
    if (pathname.endsWith('/coach_info_uploads')) {
      if (options.method==='POST') state.draft={...JSON.parse(options.body), uploaded:0}
      if (options.method==='DELETE') { state.draft=null; return Response.json([]) }
      if (searchParams.has('order')) return Response.json(state.expired && state.draft ? [state.draft] : [])
      if (!state.draft || !['owner_key','image_count','uploaded','id'].every(key=>searchParams.get(key)==='eq.'+state.draft[key])) return Response.json([])
      if (options.method==='PATCH') Object.assign(state.draft,JSON.parse(options.body))
      return Response.json([state.draft])
    }
    if (pathname.endsWith('/publish_private_message_album')) {
      const {p_owner,p_id,p_count,p_content,p_recipient,p_question,p_important,p_requires_confirmation}=JSON.parse(options.body)
      const d=state.draft
      if (!d || d.owner_key!==p_owner || d.id!==p_id || d.uploaded!==p_count || d.image_count!==p_count) return Response.json([])
      state.privateRow={id:p_id,content:p_content,sender_role:'coach',recipient_role:'swimmer',recipient_profile_id:p_recipient,
        reply_to_open_chat_id:p_question,image_count:p_count,important:p_important,requires_confirmation:p_requires_confirmation,created_at:new Date().toISOString()}
      state.draft=null
      return Response.json([state.privateRow])
    }
    if (pathname.endsWith('/important_message_inbox')) {
      assert.equal(JSON.parse(options.body).p_profile,profile.id)
      return state.inboxError ? new Response(null,{status:503}) : Response.json({pending:[{id:state.privateRow.id}],confirmed:[]})
    }
    if (pathname.endsWith('/private_messages')) {
      if (state.oldSchema && searchParams.get('select')?.includes('image_count')) return Response.json({code:'42703'}, {status:400})
      const rows=state.privateRow ? [state.privateRow] : []
      if(options.method==='DELETE') state.privateRow=null
      return Response.json(rows)
    }
    if (pathname.endsWith('/publish_coach_info_album')) {
      const {p_owner,p_id,p_count,p_content,p_groups,p_important,p_requires_confirmation}=JSON.parse(options.body)
      const d=state.draft
      if (!d || d.owner_key!==p_owner || d.id!==p_id || d.uploaded!==p_count || d.image_count!==p_count) return Response.json([])
      state.row={id:p_id,content:p_content,sender_role:'coach',visibility:'group',target_groups:p_groups,image_count:p_count,important:p_important,requires_confirmation:p_requires_confirmation}
      state.draft=null
      return Response.json([state.row])
    }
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
      return state.files.has(key) ? new Response(state.files.get(key)) : new Response(null,{status:404})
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
      return Response.json(state.row ? [state.row] : [])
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
  assert.equal(allowed.headers['Cache-Control'],'private, no-cache, must-revalidate')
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

test('24 images arrive in order as one scoped announcement with a single publication',async t=>{
  const state=mock(t)
  const batch={action:'upload-info-images',imageCount:24,offset:0,images:[image,image,image]}
  assert.equal((await request({body:batch,coach:false})).code,403)
  for(const imageCount of [0,3,25,100,'24']) assert.equal((await request({body:{...batch,imageCount}})).code,400)
  const final={action:'open-chat-message',important:true,requiresConfirmation:true,imageCount:24,targetGroups:['svart']}
  for (let offset=0;offset<24;offset+=3) {
    const result=await request({body:{...batch,offset,uploadId:final.uploadId}})
    assert.equal(result.code,200)
    final.uploadId=result.value.uploadId
    assert.equal(result.value.uploaded,offset+3)
    assert.equal(state.files.size,offset+3)
    assert.equal(state.row,null)
    if (offset===0) {
      assert.equal((await request({body:final})).code,409)
      assert.equal((await request({body:{...batch,offset:6,uploadId:final.uploadId}})).code,409)
      assert.equal((await request({body:{...batch,offset:3,uploadId:profile.id}})).code,409)
      assert.equal((await request({body:{...final,images:[image]}})).code,400)
    }
  }
  assert.equal((await request({body:final,coach:false})).code,403)
  assert.equal((await request({body:{...final,targetGroups:['inactive']}})).code,400)
  const sent=await request({body:final})
  assert.equal(sent.code,201)
  assert.equal(sent.value.message.content,'📷 24 bilder')
  assert.equal(sent.value.message.imageCount,24)
  assert.equal(sent.value.message.important,true)
  assert.equal(sent.value.message.requiresConfirmation,true)
  assert.equal((await request({body:final})).code,409)
  assert.deepEqual(state.row.target_groups,['svart'])
  const read=index=>request({coach:false,query:{infoImage:final.uploadId,index}})
  assert.deepEqual((await read('23')).value,jpeg)
  for (const index of ['24','00','-1','1.5','2e1']) assert.equal((await read(index)).code,404)
  state.viewer.training_group='orange'
  assert.equal((await read('23')).code,404)
  assert.equal(state.reads,1)
  await request({body:{action:'delete-open-chat-message',id:final.uploadId}})
  assert.equal(state.files.size,0)
})

test('incomplete uploads stay private, expired drafts are cleaned up and short last batches work',async t=>{
  const state=mock(t)
  const batch={action:'upload-info-images',imageCount:4,offset:0,images:[image,image,image]}
  state.failUpload=true
  assert.equal((await request({body:batch})).code,503)
  assert.equal(state.files.size,2)
  assert.equal(state.row,null)
  await cleanExpiredInfoUploads()
  assert.equal(state.files.size,2)
  state.expired=true
  await cleanExpiredInfoUploads()
  assert.equal(state.files.size,0)
  assert.equal(state.draft,null)
  state.failUpload=false
  const {uploadId}=(await request({body:batch})).value
  assert.equal((await request({body:{...batch,uploadId,offset:3}})).code,400)
  assert.equal((await request({body:{...batch,uploadId,offset:3,images:[image]}})).code,200)
  const sent=await request({body:{action:'open-chat-message',uploadId,imageCount:4,content:'Grenordning'}})
  assert.equal(sent.code,201)
  assert.deepEqual(state.moderation,['Grenordning'])
  await cleanExpiredInfoUploads()
  assert.equal(state.files.size,4)
})

test('SQL 175 upgrades the inline limit, enforces owner, completion and expiry, and publishes only once', {skip:!process.env.SIMKOLL_PGLITE_MODULE}, async t=>{
  const {PGlite}=await import(process.env.SIMKOLL_PGLITE_MODULE)
  const db=new PGlite()
  t.after(()=>db.close())
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
    create schema storage;
    create table storage.buckets(id text primary key,name text,public boolean,file_size_limit int,allowed_mime_types text[]);
    create table public.open_chat_messages(id uuid primary key,sender_role text,visibility text,target_groups text[],content text check(length(content)>0));
    grant all on public.open_chat_messages to service_role;`)
  const sql=name=>readFile(new URL('../supabase/migrations/'+name+'.sql',import.meta.url),'utf8')
  await db.exec(await sql('173_coach_info_images'))
  const upgrade=await sql('175_coach_info_albums')
  await db.exec(upgrade)
  await db.exec(upgrade)
  const publish=(owner='coach1',content='Hej')=>db.query("select * from publish_coach_info_album($1,$2,24,$3,array['svart'])",[profile.id,owner,content])
  await db.exec('set role authenticated')
  await assert.rejects(publish(),{code:'42501'})
  await db.exec('set role service_role')
  await db.query("insert into coach_info_uploads(id,owner_key,image_count) values ($1,'coach1',24)",[profile.id])
  assert.equal((await publish()).rows.length,0)
  await db.exec("update coach_info_uploads set uploaded=24,expires_at=now()-interval '1 minute'")
  assert.equal((await publish()).rows.length,0)
  await db.exec("update coach_info_uploads set expires_at=now()+interval '1 hour'")
  assert.equal((await publish('coach2')).rows.length,0)
  await assert.rejects(publish('coach1',''),{code:'23514'})
  assert.equal((await publish()).rows[0].image_count,24)
  assert.equal((await publish()).rows.length,0)
  await assert.rejects(db.exec("update open_chat_messages set image_count=25"),{code:'23514'})
  await assert.rejects(db.exec("update open_chat_messages set sender_role='swimmer'"),{code:'23514'})
  await assert.rejects(db.exec("update open_chat_messages set visibility='coaches'"),{code:'23514'})
})

test('private albums are bound to one dialog, never appear in the group and require the recipient on every read', async t=>{
  const state=mock(t)
  const other='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
  const thread={kind:'direct',threadId:profile.id}
  const batch={...thread,action:'upload-private-images',imageCount:24,offset:0,images:[image,image,image]}
  const final={...thread,action:'trainer-thread-message',imageCount:24,important:true,requiresConfirmation:true}
  assert.equal((await request({body:batch,coach:false})).code,403)
  assert.equal((await request({body:{...batch,imageCount:25}})).code,400)
  assert.equal((await request({body:{...final,content:'test'},coach:false})).code,403)
  for(let offset=0;offset<24;offset+=3) {
    const part=await request({body:{...batch,offset,preview:offset===0?image:undefined,uploadId:final.uploadId}})
    assert.equal(part.code,200)
    final.uploadId=part.value.uploadId
    if (!offset) {
      assert.equal((await request({body:final})).code,409)
      assert.equal((await request({body:{...batch,offset:3,threadId:other,uploadId:final.uploadId}})).code,409)
      assert.equal((await request({query:{privateImage:final.uploadId,index:'0'}})).code,404)
    }
  }
  state.viewer={...profile,id:other}
  assert.equal((await request({body:{...final,threadId:other}})).code,409)
  state.viewer=profile
  assert.equal((await request({body:{action:'open-chat-message',uploadId:final.uploadId,imageCount:24}})).code,409)
  const sent=await request({body:final})
  assert.equal(sent.code,201)
  assert.equal(sent.value.message.content,'📷 24 bilder')
  assert.equal(sent.value.message.imageCount,24)
  assert.equal(sent.value.message.important,true)
  assert.equal(sent.value.message.requiresConfirmation,true)
  assert.equal(state.privateRow.recipient_profile_id,profile.id)
  assert.equal(state.row,null)
  assert.equal((await request({body:final})).code,409)
  const query={privateImage:final.uploadId,index:'23'}
  assert.equal((await request({query:{infoImage:final.uploadId,index:'0'}})).code,404)
  state.disabled=true
  assert.equal((await request({query:{...query,index:'24'}})).code,404)
  state.viewer={...profile,id:other}
  assert.equal((await request({query,coach:false})).code,404)
  assert.equal((await request({query:{...query,index:'preview'},coach:false})).code,404)
  assert.equal(state.reads,0)
  state.viewer=profile
  assert.deepEqual((await request({query:{...query,index:'preview'},coach:false})).value,jpeg)
  for(const coach of [true,false]){
    const res=await request({query,coach})
    assert.match(res.headers['Cache-Control'],/no-store/)
    assert.deepEqual(res.value,jpeg)
    const threadRead=await request({coach,query:{privateThread:'direct',threadId:profile.id}})
    assert.equal(threadRead.value.messages[0].imageCount,24)
  }
  const preview=await request({coach:false,query:{channel:'trainer-private'}})
  assert.equal(preview.value.messages[0].imageCount,24)
  const combined=()=>request({coach:false,query:{channel:'trainer-private',includeConfirmations:'true'}})
  const inbox=(await combined()).value
  assert.deepEqual(inbox.pending,[{id:final.uploadId}])
  assert.deepEqual(inbox.messages,preview.value.messages)
  state.inboxError=true
  const partial=(await combined()).value
  assert.equal(partial.confirmationError,true)
  assert.deepEqual(partial.messages,inbox.messages)
  assert.equal((await request({body:{action:'delete-private-message',id:final.uploadId}})).code,200)
  assert.equal(state.files.size,0)
  assert.equal((await request({query,coach:false})).code,404)
})

test('one image can be sent in a private answer and old databases still serve text',async t=>{
  const state=mock(t)
  const parent='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
  state.row={id:parent,sender_role:'swimmer',sender_profile_id:profile.id,content:'Fråga'}
  const scope={kind:'question',threadId:parent,imageCount:1}
  const {uploadId}=(await request({body:{...scope,action:'upload-private-images',offset:0,images:[image]}})).value
  const body={...scope,action:'trainer-thread-message',uploadId,content:'Svar'}
  const sent=await request({body})
  assert.equal(sent.code,201)
  assert.equal(sent.value.message.imageCount,1)
  assert.equal(state.privateRow.reply_to_open_chat_id,parent)
  assert.equal(state.privateRow.recipient_profile_id,profile.id)
  state.oldSchema=true
  delete state.privateRow.image_count
  const thread=await request({coach:false,query:{privateThread:'question',threadId:parent}})
  assert.equal(thread.value.messages[0].content,'Svar')
})

test('SQL 176 scopes private albums, preserves uploads on rejection and queues cascaded deletion', {skip:!process.env.SIMKOLL_PGLITE_MODULE},async t=>{
  const {PGlite}=await import(process.env.SIMKOLL_PGLITE_MODULE)
  const db=new PGlite()
  t.after(()=>db.close())
  const sql=name=>readFile(new URL('../supabase/migrations/'+name+'.sql',import.meta.url),'utf8')
  await db.exec(`create role anon; create role authenticated; create role service_role bypassrls;
    create table profiles(id uuid primary key,active boolean,approval_status text);
    create table open_chat_messages(id uuid primary key,sender_role text,sender_profile_id uuid,visibility text,target_groups text[],content text,image_count smallint default 0);`)
  for (const migration of ['016_private_messages','101_private_chat_replies','175_coach_info_albums','176_private_message_albums','176_private_message_albums']) await db.exec(await sql(migration))
  const other='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
  const publish=(owner='private:coach:question:q',recipient=profile.id)=>db.query(
    'select * from publish_private_message_album($1,$2,1,$3,$4,$5)',[profile.id,owner,'Svar',recipient,other])
  await db.exec(`grant all on all tables in schema public to service_role;
    insert into profiles values ('${profile.id}',true,'approved'), ('${other}',true,'approved');
    insert into open_chat_messages (id,sender_role,sender_profile_id) values ('${other}','swimmer','${profile.id}');
    set role authenticated`)
  await assert.rejects(publish(),{code:'42501'})
  await db.exec('set role service_role')
  await db.query("insert into coach_info_uploads(id,owner_key,image_count) values ($1,'private:coach:question:q',1)",[profile.id])
  assert.equal((await publish()).rows.length,0)
  await db.exec('update coach_info_uploads set uploaded=1')
  assert.equal((await publish('private:other')).rows.length,0)
  assert.equal((await publish(undefined,other)).rows.length,0)
  assert.equal((await publish()).rows[0].image_count,1)
  assert.equal((await publish()).rows.length,0)
  await assert.rejects(db.exec("update private_messages set image_count=25"),{code:'23514'})
  await assert.rejects(db.exec("update private_messages set recipient_role='coach'"),{code:'23514'})
  await db.query('delete from profiles where id=$1',[profile.id])
  assert.equal((await db.query('select owner_key from coach_info_uploads')).rows[0].owner_key,'private:deleted')
})

test('one protected preview per album follows group access, optional acknowledgements and cleanup',async t=>{
  const state=mock(t)
  const compact=Buffer.from(jpeg)
  compact[30]=42
  const body={...post,important:true,preview:data(compact)}
  assert.equal((await request({body:{...body,preview:'broken'}})).code,400)
  assert.equal((await request({body:{...body,important:false,requiresConfirmation:true}})).code,400)
  const sent=await request({body})
  assert.equal(sent.code,201)
  assert.equal(sent.value.message.important,true)
  assert.equal(sent.value.message.requiresConfirmation,undefined)
  assert.equal(state.files.size,3)
  const read=index=>request({coach:false,query:{infoImage:state.row.id,index}})
  assert.deepEqual((await read('preview')).value,compact)
  assert.deepEqual((await read('0')).value,jpeg)
  state.viewer.training_group='orange'
  assert.equal((await read('preview')).code,404)
  assert.equal(state.reads,2)
  await request({body:{action:'delete-open-chat-message',id:state.row.id}})
  assert.equal(state.files.size,0)
  assert.equal((await request({body:post})).code,201)
  state.viewer.training_group='svart'
  assert.equal((await read('preview')).code,404)
  assert.deepEqual((await read('1')).value,jpeg)
})

test('swimmer album revalidation skips storage only after current access checks', async t=>{
  const state=mock(t)
  await request({body:{...post,preview:image}})
  const query={infoImage:state.row.id,index:'0'}
  const original=await request({coach:false,query})
  const tag=original.headers.ETag
  assert.ok(tag)
  assert.equal(original.headers.Vary,'Cookie, X-Simkoll-Code')
  const recheck=(index='0')=>request({coach:false,query:{...query,index},headers:{'if-none-match':tag}})
  const cached=await recheck()
  assert.equal(cached.code,304)
  assert.equal(cached.value,undefined)
  assert.equal(cached.headers.ETag,tag)
  assert.equal(state.reads,1)
  for(const index of ['preview','1']){
    const other=await recheck(index)
    assert.equal(other.code,200)
    assert.notEqual(other.headers.ETag,tag)
  }
  const coach=await request({query,headers:{'if-none-match':tag}})
  assert.equal(coach.code,200)
  assert.match(coach.headers['Cache-Control'],/no-store/)
  state.viewer.id='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
  const other=await recheck()
  assert.equal(other.code,200)
  assert.notEqual(other.headers.ETag,tag)
  state.viewer={...profile}
  const reads=state.reads
  state.disabled=true
  assert.equal((await recheck()).code,404)
  state.disabled=false
  state.viewer.training_group='orange'
  assert.equal((await recheck()).code,404)
  state.viewer.training_group='svart'
  state.row.deleted_at=new Date().toISOString()
  assert.equal((await recheck()).code,404)
  state.viewer=null
  assert.equal((await recheck()).code,403)
  assert.equal(state.reads,reads)
})

test('only visible group albums receive cache keys scoped to the logged-in account and session', async t => {
  const state = mock(t)
  await request({body:post})
  const query = {openChat:'true'}
  const read = headers => request({coach:false, query, headers})
  const first = await read()
  assert.equal(first.code, 200)
  assert.equal(first.headers['Cache-Control'], 'no-store')
  const id = state.row.id
  const key = first.value.openChat.albumKeys[id]
  assert.equal(Buffer.from(key, 'base64').length, 32)
  assert.equal((await read()).value.openChat.albumKeys[id], key)
  assert.notEqual((await read({cookie:'simkoll_session=second'})).value.openChat.albumKeys[id], key)
  assert.equal((await request({query})).value.openChat.albumKeys, undefined)
  state.viewer.id = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
  assert.notEqual((await read()).value.openChat.albumKeys[id], key)
  state.viewer.training_group = 'other'
  assert.equal((await read()).value.openChat.albumKeys, undefined)
  state.viewer.training_group = 'svart'
  state.disabled = true
  assert.equal((await read()).value.openChat.albumKeys, undefined)
})
