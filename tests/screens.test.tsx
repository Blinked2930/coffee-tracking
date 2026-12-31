// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ReactElement } from 'react'
import { fakeSupabase, type Tables } from './fakeSupabase'
import type { KafeLog, User } from '../src/types'

const db = vi.hoisted(() => ({ client: null as any }))
vi.mock('../src/lib/supabase', () => ({
  supabase: new Proxy({}, { get: (_, key) => db.client[key] }),
}))

import Feed from '../src/components/Feed'
import Leaderboard from '../src/components/Leaderboard'
import ManageFriendsModal from '../src/components/ManageFriendsModal'
import ReactionBar from '../src/components/ReactionBar'
import { LanguageProvider, useLanguage } from '../src/contexts/LanguageContext'

const user = (id: string, name: string): User => ({ id, name, created_at: '2026-01-01T00:00:00Z' })
const people = [user('ana', 'Ana'), user('ben', 'Ben'), user('cal', 'Cal'), user('dea', 'Dea'), user('gh', 'Ghost')]
const [ana] = people
const byId = (id: string) => people.find((p) => p.id === id)
const daysAgo = (n: number) => new Date(Date.now() - n * 86400000).toISOString()
const kafes = (user_id: string, count: number, age = 1) =>
  Array.from({ length: count }, (_, i) => ({ id: `${user_id}${age}-${i}`, user_id, type: 'kafe', created_at: daysAgo(age) }))

let tables: Tables
const show = (ui: ReactElement) => render(<LanguageProvider>{ui}</LanguageProvider>)

beforeEach(() => {
  localStorage.clear()
  tables = {
    users: people.map((p) => ({ ...p })),
    friendships: [
      { id: 'f1', requester_id: 'ben', receiver_id: 'ana', status: 'accepted' },
      { id: 'f2', requester_id: 'cal', receiver_id: 'ana', status: 'pending' },
    ],
    kafes: [...kafes('ana', 2), ...kafes('ben', 3), ...kafes('cal', 5), ...kafes('gh', 9), ...kafes('ana', 9, 40)],
    leaderboard_scores: [['ana', 'Ana', 11], ['ben', 'Ben', 3], ['cal', 'Cal', 5], ['gh', 'Ghost', 9]]
      .map(([user_id, name, total_kafes]) => ({ user_id, name, total_kafes })),
    reactions: [{ kafe_id: 'k', user_id: 'ben', emoji: '🔥' }],
  }
  db.client = fakeSupabase(tables)
})
afterEach(cleanup)

describe('Leaderboard', () => {
  const ranking = () => screen.queryAllByText(/^(Ana|Ben|Cal|Dea|Ghost)$/).map((e) => e.textContent)
  const open = () => show(<Leaderboard currentUser={ana} getUserMap={byId} />)

  it('ranks you and your accepted friends by the last 30 days', async () => {
    open()
    await waitFor(() => expect(ranking()).toEqual(['Ben', 'Ana']))
  })
  it('counts everything for all time', async () => {
    open()
    fireEvent.click(screen.getByText('All-Time'))
    await waitFor(() => expect(ranking()).toEqual(['Ana', 'Ben']))
    expect(screen.getByText('11')).toBeTruthy()
  })
  it('shows everyone in the global list except test accounts', async () => {
    open()
    fireEvent.click(screen.getByText('Top 5 Global'))
    await waitFor(() => expect(ranking()).toEqual(['Cal', 'Ben', 'Ana']))
  })
})

describe('Feed', () => {
  it('shows your kafes and your friends\', not strangers\'', async () => {
    const logs = ['ana', 'ben', 'cal'].map((u) => ({ id: u, user_id: u, type: 'kafe', created_at: daysAgo(1) }) as KafeLog)
    show(<Feed logs={logs} getUserMap={byId} currentUser={ana} onLoadMore={() => {}} hasMore={false} />)
    await screen.findByText('Ben')
    expect(screen.getByText('Ana')).toBeTruthy()
    expect(screen.queryByText('Cal')).toBeNull()
  })
})

describe('Friends', () => {
  const open = () => show(<ManageFriendsModal currentUser={ana} onClose={() => {}} />)

  it('finds people by name, without you or test accounts', async () => {
    open()
    await screen.findByText('Dea')
    expect(screen.queryByText('Ana')).toBeNull()
    expect(screen.queryByText('Ghost')).toBeNull()
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'BE' } })
    expect(screen.getByText('Ben')).toBeTruthy()
    expect(screen.queryByText('Dea')).toBeNull()
  })
  it('sends a request that waits for an answer', async () => {
    open()
    fireEvent.change(await screen.findByRole('textbox'), { target: { value: 'dea' } })
    await screen.findByText('Dea')
    fireEvent.click(screen.getByRole('button', { name: /add/i }))
    await waitFor(() => expect(tables.friendships).toHaveLength(3))
    expect(tables.friendships[2]).toMatchObject({ requester_id: 'ana', receiver_id: 'dea', status: 'pending' })
  })
})

describe('Reactions', () => {
  it('adds yours to the count, and takes only yours away again', async () => {
    show(<ReactionBar kafeId="k" currentUser={ana} />)
    const fire = () => screen.getByRole('button', { name: /🔥/ })
    await waitFor(() => expect(fire().textContent).toBe('🔥1'))
    fireEvent.click(fire())
    expect(fire().textContent).toBe('🔥2')
    await waitFor(() => expect(tables.reactions).toHaveLength(2))
    fireEvent.click(fire())
    expect(fire().textContent).toBe('🔥1')
    await waitFor(() => expect(tables.reactions.map((r) => r.user_id)).toEqual(['ben']))
  })
})

describe('Language', () => {
  const Probe = () => {
    const { t, toggleLang } = useLanguage()
    return <button onClick={toggleLang}>{t('save')}|{t('not a key')}</button>
  }
  it('switches to Albanian, remembers it, and shows an unknown key as it is', () => {
    show(<Probe />)
    fireEvent.click(screen.getByText('Save Changes|not a key'))
    expect(screen.getByText('Ruaj|not a key')).toBeTruthy()
    cleanup()
    show(<Probe />)
    expect(screen.getByText('Ruaj|not a key')).toBeTruthy()
  })
})
