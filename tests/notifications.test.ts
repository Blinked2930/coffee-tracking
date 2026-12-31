import { beforeEach, describe, expect, it, vi } from 'vitest'
import { world } from './stubs'

vi.stubGlobal('Deno', { env: { get: (k: string) => `test-${k}` } })

const functions = import.meta.glob('../supabase/functions/*/index.ts')
const sub = (user_id: string, device = user_id) => ({ user_id, subscription: { endpoint: device } })

/** Loads one function afresh and calls it the way Supabase would. */
async function call(name: string, body?: unknown) {
  vi.resetModules()
  const stubs = await import('./stubs')
  Object.assign(stubs.world, { ...world, sent: world.sent })
  await functions[`../supabase/functions/${name}/index.ts`]()
  return stubs.world.handler!(new Request('http://x', { method: 'POST', body: JSON.stringify(body ?? {}) }))
}

beforeEach(() => {
  vi.spyOn(console, 'log').mockImplementation(() => {})
  vi.spyOn(console, 'error').mockImplementation(() => {})
  world.sent = []
  world.broken = []
  world.tables = {
    users: [{ id: 'ana', name: 'Ana Hoxha' }, { id: 'ben', name: 'Ben' }, { id: 'cal', name: 'Cal' }, { id: 'dea', name: 'Dea' }],
    friendships: [
      { id: 1, requester_id: 'ana', receiver_id: 'ben', status: 'accepted' },
      { id: 2, requester_id: 'cal', receiver_id: 'ana', status: 'accepted' },
      { id: 3, requester_id: 'ana', receiver_id: 'dea', status: 'pending' },
    ],
    push_subscriptions: ['ana', 'ben', 'cal', 'dea'].map((u) => sub(u)),
    kafes: [{ id: 'k1', user_id: 'ana', created_at: new Date().toISOString() }],
  }
})
const to = () => world.sent.map((s) => s.to).sort()

describe('a new kafe', () => {
  const log = (user_id: string, type = 'turkish_kafe') => call('broadcast-kafe', { record: { user_id, type } })

  it('tells accepted friends, whoever sent the request, and nobody else', async () => {
    await log('ana')
    expect(to()).toEqual(['ben', 'cal'])
    expect(world.sent[0].body).toBe('Ana Hoxha logged a Turkish Kafe!')
  })
  it('tells nobody when there are no friends', async () => {
    expect((await log('dea')).status).toBe(200)
    expect(to()).toEqual([])
  })
  it('still reaches the others when one phone fails', async () => {
    world.broken = ['ben']
    expect((await log('ana')).status).toBe(200)
    expect(to()).toEqual(['cal'])
  })
  it('reads subscriptions saved as text too', async () => {
    world.tables.push_subscriptions = [{ user_id: 'ben', subscription: '{"endpoint":"ben"}' }]
    await log('ana')
    expect(to()).toEqual(['ben'])
  })
})

describe('a friend request', () => {
  it('tells only the person who received it', async () => {
    await call('friend-request', { record: world.tables.friendships[2] })
    expect(world.sent).toEqual([{ to: 'dea', title: 'New Friend Request! 👋', body: 'Ana Hoxha wants to connect with you.' }])
  })
  it('says nothing once it is accepted', async () => {
    await call('friend-request', { record: world.tables.friendships[0] })
    expect(to()).toEqual([])
  })
})

describe('comments and reactions', () => {
  const react = (table: string, record = {}) =>
    call('notify-interaction', { table, record: { kafe_id: 'k1', user_id: 'ben', ...record } })

  it('tells the owner of the kafe what was said', async () => {
    await react('comments', { content: 'Nice cup' })
    expect(world.sent).toEqual([{ to: 'ana', title: '💬 Ben commented on your Kafe!', body: 'Nice cup' }])
  })
  it('tells the owner about a reaction', async () => {
    await react('reactions', { emoji: '🔥' })
    expect(world.sent[0]).toMatchObject({ to: 'ana', body: 'Ben 🔥 your Kafe.' })
  })
  it('says nothing about your own', async () => {
    await react('comments', { user_id: 'ana' })
    expect(to()).toEqual([])
  })
  it('turns away an incomplete message and a missing kafe', async () => {
    expect((await react('comments', { user_id: '' })).status).toBe(400)
    expect((await react('comments', { kafe_id: 'gone' })).status).toBe(404)
  })
})

describe('the reminder', () => {
  const daysAgo = (n: number) => new Date(Date.now() - n * 86400000).toISOString()

  it('goes to people with no kafe in the last three days, by first name', async () => {
    world.tables.kafes = [
      { user_id: 'ben', created_at: daysAgo(2) },
      { user_id: 'ana', created_at: daysAgo(4) },
    ]
    await call('daily-reminder')
    expect(to()).toEqual(['ana', 'cal', 'dea'])
    expect(world.sent.find((s) => s.to === 'ana')?.title).toBe('Ana! Wake up! ☀️')
  })
  it('reaches a shared phone once, and not at all if someone on it is active', async () => {
    world.tables.push_subscriptions = [sub('ana', 'shared'), sub('ben', 'shared'), sub('cal', 'kitchen'), sub('dea', 'kitchen')]
    await call('daily-reminder')
    expect(to()).toEqual(['kitchen'])
  })
})
