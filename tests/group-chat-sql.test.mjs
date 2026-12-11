import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

const uuid = value => `11111111-1111-4111-8111-${String(value).padStart(12, '0')}`
const [coach, otherCoach, swimmer, otherSwimmer, group, message, replacement, muted] = Array.from({ length: 8 }, (_, i) => uuid(i + 1))
const pgliteModule = process.env.SIMKOLL_PGLITE_MODULE

test('group chat SQL keeps message access, membership changes and alerts scoped to the group', { skip: !pgliteModule }, async () => {
  const { PGlite } = await import(pgliteModule)
  const db = new PGlite()
  try {
    await db.exec(`
      create role anon; create role authenticated; create role service_role bypassrls;
      create table public.profiles(id uuid primary key, display_name text, emoji text, active boolean default true, approval_status text default 'approved');
      create table public.coach_accounts(id uuid primary key, display_name text, status text default 'active');
    `)
    await db.exec(await readFile(new URL('../supabase/migrations/078_web_push.sql', import.meta.url), 'utf8'))
    const migration = await readFile(new URL('../supabase/migrations/157_group_chats.sql', import.meta.url), 'utf8')
    await db.exec(migration)
    await db.exec(migration)
    const receipts = await readFile(new URL('../supabase/migrations/158_group_chat_read_receipts.sql', import.meta.url), 'utf8')
    await db.exec(receipts)
    await db.exec(receipts)
    await db.query(`insert into public.profiles(id, display_name) values ($1,'Medlem'),($2,'Utanför'),($3,'Avstängd push')`, [swimmer, otherSwimmer, muted])
    await db.query(`insert into public.coach_accounts(id, display_name) values ($1,'Tränare A'),($2,'Tränare B')`, [coach, otherCoach])
    await db.query(`insert into public.push_subscriptions(endpoint_hash, profile_id, coach_id, subscription, private_messages) values
      ('coach',null,$1,'{}',true),('swimmer',$2,null,'{}',true),('other',$3,null,'{}',true),('muted',$4,null,'{}',false)`, [coach, swimmer, otherSwimmer, muted])
    await db.exec('grant select on public.profiles, public.coach_accounts, public.push_subscriptions to service_role; set role authenticated;')
    await assert.rejects(db.query('select * from public.group_chat_messages'), /permission denied/)
    await assert.rejects(db.query('select public.group_chat_list($1,$2)', ['swimmer', swimmer]), /permission denied/)
    await assert.rejects(db.query('select public.group_chat_thread($1,$2,$3,null,null,null)', [group, 'swimmer', swimmer]), /permission denied/)
    await db.exec('set role service_role')
    const rpc = async (functionName, args) => {
      const placeholders = args.map((_, i) => `$${i + 1}`).join(',')
      return (await db.query(`select public.group_chat_${functionName}(${placeholders}) as result`, args)).rows[0].result
    }
    const manage = (owner, action, version, swimmers = [], coaches = [], id = group) => rpc('manage', [id, owner, action, version, 'Läger', swimmers, coaches])
    const thread = (role, actor, after = null, before = null) => rpc('thread', [group, role, actor, after, before, null])
    const list = (role, actor) => rpc('list', [role, actor])
    const send = (role, actor, id, text) => rpc('send', [group, role, actor, id, text])
    const devices = async id => (await db.query('select profile_id, coach_id from public.group_chat_push_devices($1,$2)', [group, id])).rows

    await assert.rejects(manage(coach, 'create', null, [uuid(99)], [], replacement), { code: 'PT400' })
    assert.deepEqual(await list('coach', coach), [])
    assert.deepEqual(await manage(coach, 'create', null, [swimmer, muted], [otherCoach]), { id: group })
    assert.deepEqual(await manage(coach, 'create', null, [swimmer, muted], [otherCoach]), { id: group })
    assert.equal((await list('coach', coach))[0].memberCount, 4)
    assert.equal((await thread('coach', otherCoach)).members.length, 4)
    assert.deepEqual(await list('swimmer', otherSwimmer), [])
    await assert.rejects(thread('swimmer', otherSwimmer), { code: 'PT404' })
    await assert.rejects(send('swimmer', otherSwimmer, message, 'Utanför gruppen'), { code: 'PT404' })

    const sent = await send('coach', coach, message, 'Samling 08.00')
    assert.equal(sent.written, true)
    assert.equal((await send('coach', coach, message, 'Samling 08.00')).written, false)
    const firstView = await thread('swimmer', swimmer)
    assert.equal(firstView.messages.length, 1)
    assert.equal(firstView.messages[0].senderId, coach)
    assert.deepEqual(firstView.readPositions, {})
    assert.equal((await list('coach', coach))[0].unread, 0)
    assert.equal((await list('swimmer', swimmer))[0].unread, 1)
    assert.deepEqual(await devices(message), [{ profile_id: swimmer, coach_id: null }])
    assert.equal(Number(await rpc('read', [group, 'swimmer', swimmer, sent.message.seq])), sent.message.seq)
    assert.equal(Number(await rpc('read', [group, 'swimmer', swimmer, 0])), sent.message.seq)
    assert.equal((await list('swimmer', swimmer))[0].unread, 0)
    assert.deepEqual(await devices(message), [])
    const nextPoll = await rpc('thread', [group, 'coach', coach, sent.message.seq, null, 1])
    assert.equal(nextPoll.members, null)
    assert.deepEqual(nextPoll.messages, [])
    assert.deepEqual(nextPoll.readPositions, { [`swimmer:${swimmer}`]: sent.message.seq })

    const answer = await send('swimmer', swimmer, replacement, 'Jag kommer')
    await rpc('read', [group, 'coach', otherCoach, answer.message.seq])
    assert.deepEqual(await devices(replacement), [{ profile_id: null, coach_id: coach }])
    assert.deepEqual((await thread('coach', coach, sent.message.seq)).messages.map(item => item.id), [replacement])
    assert.deepEqual((await thread('coach', coach, null, answer.message.seq)).messages.map(item => item.id), [message])
    await db.query(`insert into public.group_chat_messages(id,group_id,coach_id,content)
      select gen_random_uuid(),$1,$2,'Äldre meddelande ' || n from generate_series(1,41) n`, [group, coach])
    const tail = await thread('coach', coach)
    assert.equal(tail.hasMore, true)
    assert.equal(tail.messages.length, 40)
    const firstPage = await thread('coach', coach, null, tail.messages[0].seq)
    assert.equal(firstPage.hasMore, false)
    assert.equal(firstPage.messages.length, 3)
    assert.equal(firstPage.messages[0].id, message)
    await manage(otherCoach, 'update', 1, [otherSwimmer], [coach])
    await assert.rejects(manage(coach, 'update', 1, [swimmer]), { code: 'PT409' })
    await assert.rejects(thread('swimmer', swimmer), { code: 'PT404' })
    await assert.rejects(rpc('read', [group, 'swimmer', swimmer, answer.message.seq]), { code: 'PT404' })
    const history = await thread('swimmer', otherSwimmer, null, tail.messages[0].seq)
    assert.equal(history.messages[0].content, 'Samling 08.00')
    assert.deepEqual(history.readPositions, { [`coach:${otherCoach}`]: answer.message.seq })
    await manage(coach, 'delete', 2)
    assert.deepEqual(await list('swimmer', otherSwimmer), [])
    assert.deepEqual(await devices(replacement), [])
    assert.equal((await db.query('select count(*)::integer as count from public.group_chat_messages')).rows[0].count, 0)
  } finally { await db.close() }
})
