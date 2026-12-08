import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

test('goal archive keeps existing history and blocks replies until restoration', { skip: !process.env.SIMKOLL_PGLITE_MODULE }, async () => {
  const { PGlite } = await import(process.env.SIMKOLL_PGLITE_MODULE)
  const db = new PGlite()
  try {
    await db.exec(`
      create table development_goals(id text primary key, status text not null);
      create table goal_updates(goal_id text references development_goals(id), content text not null);
      insert into development_goals values('goal-one', 'paused');
      insert into goal_updates values('goal-one', 'Ett tidigare svar');
    `)
    const migration = await readFile(new URL('../supabase/migrations/155_development_goal_archive.sql', import.meta.url), 'utf8')
    await db.exec(migration)
    await db.exec(migration)
    assert.equal((await db.query('select archived_at from development_goals')).rows[0].archived_at, null)
    await db.exec("update development_goals set archived_at = now() where id = 'goal-one'")
    assert.equal((await db.query('select status from development_goals')).rows[0].status, 'paused')
    assert.equal((await db.query('select content from goal_updates')).rows[0].content, 'Ett tidigare svar')
    await assert.rejects(db.exec("insert into goal_updates values('goal-one', 'Skickat från en gammal flik')"), /GOAL_ARCHIVED/)
    await db.exec("update development_goals set archived_at = null where id = 'goal-one'")
    await db.exec("insert into goal_updates values('goal-one', 'Svar efter återställning')")
    assert.equal((await db.query('select count(*)::int as total from goal_updates')).rows[0].total, 2)
  } finally {
    await db.close()
  }
})
