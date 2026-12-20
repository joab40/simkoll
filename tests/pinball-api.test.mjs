import test from 'node:test'
import assert from 'node:assert/strict'
import {
  advancePinball, createPinballGame, PINBALL_KEY, PINBALL_LAUNCH, PINBALL_ROUND_SECONDS, PINBALL_STEP, pinballReady, pinballReplay, setPinballControl,
} from '../src/pinball-engine.js'

process.env.SUPABASE_URL = 'https://pinball-fixture.invalid'
process.env.SUPABASE_SECRET_KEY = 'fixture-only'
process.env.SIMKOLL_SWIMMER_CODE = 'pinball-swimmer'
process.env.SIMKOLL_COACH_CODE = 'pinball-coach'
const { default: handler } = await import('../api/points.js')

const row = { profile_id: 'player', game_key: PINBALL_KEY, created_at: '2026-01-05T07:00:00Z', profiles: { display_name: 'Simmare', emoji: '🏊' } }
const json = data => ({ ok: true, json: async () => data })
const published = { gameKey: PINBALL_KEY, startDate: '2020-01-01', endDate: '2020-01-07', published: true }

function fixture({ schedule = [published], session = true, testProfile = false, lifetime = [] } = {}) {
  const calls = []
  globalThis.fetch = async (raw, options = {}) => {
    const url = new URL(raw)
    assert.equal(url.hostname, 'pinball-fixture.invalid')
    const path = url.pathname.split('/rest/v1/')[1]
    calls.push({ path, query: url.searchParams, method: options.method, body: JSON.parse(options.body || '{}'), headers: options.headers })
    if (options.method) return json([])
    if (path === 'artifact_catalog' && url.searchParams.get('artifact_key') === 'eq.norrland_ragnarok') return json([{ id: 'secret' }])
    if (path === 'profile_sessions') return json(session ? [{ profile_id: 'player' }] : [])
    if (path === 'profiles') return json([{ id: 'player', is_test_profile: testProfile }])
    if (path === 'app_settings') return json([{ setting_value: { schedule } }])
    if (path === 'game_scores') return json(lifetime)
    return json([])
  }
  return calls
}

async function call(body, query = {}, code = 'pinball-swimmer') {
  const response = { setHeader() {}, status(code) { this.code = code; return this }, json(data) { this.data = data; return this } }
  await handler({ method: body ? 'POST' : 'GET', query, body, headers: { 'x-simkoll-code': code, cookie: 'simkoll_session=fixture' } }, response)
  return response
}

function completedRound() {
  const game = createPinballGame()
  for (let frame = 0; frame < PINBALL_ROUND_SECONDS / PINBALL_STEP && game.status === 'playing'; frame += 1) {
    if (pinballReady(game)) {
      setPinballControl(game, PINBALL_LAUNCH, true)
      setPinballControl(game, PINBALL_LAUNCH, false)
    }
    advancePinball(game, 1 / 30)
    game.events.length = 0
  }
  return { action: 'submit-game-score', gameKey: PINBALL_KEY, score: game.score, replay: pinballReplay(game) }
}

test('replays save only the signed-in swimmer and updates cannot overwrite a higher record', async () => {
  const round = completedRound()
  const calls = fixture({ lifetime: [{ ...row, score: round.score + 100 }] })
  const response = await call({ ...round, profileId: 'another-profile' })
  assert.equal(response.code, 200)
  assert.equal(response.data.ownProfileId, 'player')
  assert.equal(response.data.weekly, undefined)
  assert.equal(response.data.lifetime.ownBest, round.score + 100)
  const [insert, update] = calls.filter(item => item.method)
  assert.equal(insert.body.profile_id, 'player')
  assert.equal(insert.query.get('on_conflict'), 'profile_id,game_key,week_start')
  assert.equal(update.query.get('score'), 'lt.' + round.score)
  assert.equal(update.query.get('week_start'), 'eq.' + insert.body.week_start)
  const writes = calls.filter(item => item.method)
  assert.deepEqual(writes.map(item => item.path), ['game_scores', 'game_scores', 'rpc/record_arcade_round'])
  assert.deepEqual(writes[2].body, { p_profile_id: 'player', p_game_key: 'norrland' })
})

test('a mismatched score, a test profile or an unpublished game cannot write highscores', async () => {
  const round = completedRound()
  const forged = fixture()
  assert.equal((await call({ ...round, score: round.score + 1 })).code, 400)
  assert.ok(forged.every(item => !item.method))
  for (const setup of [{ schedule: [] }, { session: false }, { testProfile: true }]) {
    const calls = fixture(setup)
    assert.equal((await call(round)).code, 403)
    assert.ok(calls.every(item => !item.method))
  }
})

test('only the all-time board is fetched, retaining the best result across weeks', async () => {
  const rival = { ...row, profile_id: 'rival', profiles: { display_name: 'Rival' } }
  const calls = fixture({
    lifetime: [{ ...row, score: 500 }, { ...rival, score: 400 }, { ...row, score: 80 }] })
  const response = await call(null, { game: PINBALL_KEY })
  assert.equal(response.code, 200)
  assert.equal(response.data.weekly, undefined)
  assert.ok(calls.filter(item => item.path === 'game_scores').every(item => !item.query.has('week_start')))
  assert.deepEqual(response.data.lifetime.leaderboard.map(item => item.score), [500, 400])
})

test('the game is in the coach catalog and uses the existing publication schedule', async () => {
  fixture({ schedule: [] })
  const library = await call(null, { games: 'true' }, 'pinball-coach')
  assert.equal(library.code, 200)
  assert.ok(library.data.catalog.some(game => game.title === 'Norrlandsmästerskapen' && game.route === PINBALL_KEY))
  const player = await call(null, { games: 'true' })
  assert.equal(player.data.catalog.some(game => game.key === PINBALL_KEY), false)
})

function guardianRound(replayVersion) {
  const game = createPinballGame({ replayVersion })
  while (game.status === 'playing') {
    if (pinballReady(game)) {
      setPinballControl(game, PINBALL_LAUNCH, true)
      setPinballControl(game, PINBALL_LAUNCH, false)
    }
    for (const side of [0, 1]) {
      const hit = game.balls.some(ball => !ball.parked && ball.y > 675 && ball.y < 765 &&
        ball.vy > 0 && (side ? ball.x > 263 : ball.x < 264))
      setPinballControl(game, side, hit)
    }
    advancePinball(game, 1 / 60)
  }
  return game
}

test('rounds already started with the previous physics retain their score', async () => {
  fixture()
  const game = guardianRound(13)
  assert.equal(game.score, 7_902_794)
  const response = await call({ action: 'submit-game-score', gameKey: PINBALL_KEY, score: game.score, replay: pinballReplay(game) })
  assert.equal(response.code, 200)
})

test('a verified four-guardian round saves above the old cap and unlocks the exclusive artifact', async () => {
  const calls = fixture()
  const game = guardianRound()
  assert.equal(game.victories, 4)
  // Same input sequence in Apple JavaScriptCore, including the five-ball final.
  assert.equal(game.score, 5_467_578)
  assert.equal(game.tick, 33_023)
  const response = await call({ action: 'submit-game-score', gameKey: PINBALL_KEY, score: game.score, replay: pinballReplay(game) })
  assert.equal(response.code, 200)
  assert.ok(calls.some(item => item.path === 'game_scores' && item.body.score === game.score))
  assert.ok(calls.some(item => item.path === 'profile_artifacts' && item.body.artifact_id === 'secret' && item.body.profile_id === 'player'))
  assert.ok(calls.some(item => item.path === 'game_scores' && item.query.getAll('score').includes('lte.10000000')))
})

test('client victory flags cannot grant the secret artifact', async () => {
  const calls = fixture()
  assert.equal((await call({ ...completedRound(), victories: 4 })).code, 200)
  assert.ok(!calls.some(item => item.path === 'profile_artifacts'))
})
