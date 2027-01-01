// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeSupabase, type Tables } from './fakeSupabase'

const db = vi.hoisted(() => ({ client: null as any }))
vi.mock('../src/lib/supabase', () => ({
  supabase: new Proxy({}, { get: (_, key) => db.client[key] }),
}))

import App from '../src/App'
import ChangePinModal from '../src/components/ChangePinModal'

const ana = { id: 'ana', name: 'Ana', username: 'ana', created_at: '2026-01-01T00:00:00Z' }
let tables: Tables
let password: string
let session: any
let asked: string[]
const wrong = { name: 'AuthApiError', status: 400 }

beforeEach(() => {
  localStorage.clear()
  tables = { users: [{ ...ana }], kafes: [], friendships: [], leaderboard_scores: [], reactions: [] }
  password = '1111kafe'
  session = null
  asked = []
  const fake = fakeSupabase(tables)
  db.client = {
    ...fake,
    from: (table: string) => {
      const q = fake.from(table)
      const select = q.select
      q.select = (cols: string) => { if (table === 'users') asked.push(cols); return select(cols) }
      return q
    },
    auth: {
      getSession: vi.fn(async () => ({ data: { session }, error: null })),
      signInWithPassword: vi.fn(async (p: any) => {
        if (p.password !== password) return { error: wrong }
        session = { user: { email: p.email } }
        return { error: null }
      }),
      signUp: vi.fn(async () => ({ data: { user: { id: 'new' } }, error: null })),
      updateUser: vi.fn(async (p: any) => { password = p.password; return { error: null } }),
      signOut: vi.fn(async () => ({ error: null })),
    },
  }
})
afterEach(cleanup)

const type = (el: Element, value: string) => fireEvent.change(el, { target: { value } })
const stored = () => JSON.stringify({ ...localStorage })
const atLogin = () => screen.findByText('New here? Come join!')

describe('PINs are never stored', () => {
  it('logs in without keeping the PIN or asking for it', async () => {
    render(<App />)
    await atLogin()
    await waitFor(() => expect(stored()).toContain('kafe_users_cache'))
    type(screen.getByPlaceholderText('e.g. @emmett'), 'Ana')
    type(screen.getByPlaceholderText('••••'), '1111')
    fireEvent.submit(document.querySelector('form')!)
    await waitFor(() => expect(localStorage.getItem('kafe_user')).toContain('ana'))
    expect(stored()).not.toMatch(/1111|"pin"/)
    for (const cols of asked) expect(cols).not.toMatch(/\*|pin/)
  })
  it('signs up without saving the PIN', async () => {
    render(<App />)
    fireEvent.click(await atLogin())
    type(screen.getByPlaceholderText('e.g. Emmett Frett'), 'Ben')
    type(screen.getByPlaceholderText('emmett'), 'ben')
    type(screen.getByPlaceholderText('••••'), '2222')
    fireEvent.submit(document.querySelector('form')!)
    await waitFor(() => expect(tables.users).toHaveLength(2))
    expect(tables.users[1]).toMatchObject({ id: 'new', name: 'Ben', username: 'ben' })
    await waitFor(() => expect(localStorage.getItem('kafe_user')).toContain('ben'))
    expect(JSON.stringify(tables.users) + stored()).not.toMatch(/2222|"pin"/)
  })
})

describe('phones that still have a PIN from an older version', () => {
  const open = (saved: object) => { localStorage.setItem('kafe_user', JSON.stringify(saved)); render(<App />) }

  it('forget it when already signed in', async () => {
    session = { user: {} }
    open({ ...ana, pin: '1111' })
    await waitFor(() => expect(JSON.parse(localStorage.getItem('kafe_user')!)).toEqual(ana))
    expect(db.client.auth.signInWithPassword).not.toHaveBeenCalled()
  })
  it('use it once to stay signed in, then forget it', async () => {
    open({ ...ana, pin: '1111' })
    await waitFor(() => expect(JSON.parse(localStorage.getItem('kafe_user')!)).toEqual(ana))
    expect(session).not.toBeNull()
  })
  it('go to the login screen if the PIN was changed, or there is none', async () => {
    open({ ...ana, pin: '9999' })
    await atLogin()
    cleanup()
    open(ana)
    await atLogin()
  })
  it('stay as they are without a connection', async () => {
    db.client.auth.getSession = async () => ({ data: { session: null }, error: { name: 'AuthRetryableFetchError' } })
    open({ ...ana, pin: '1111' })
    await new Promise((r) => setTimeout(r, 50))
    expect(localStorage.getItem('kafe_user')).toContain('1111')
    expect(screen.queryByText('New here? Come join!')).toBeNull()
  })
})

describe('changing your PIN', () => {
  const change = (current: string, next: string, repeat = next) => {
    session = { user: { email: 'ana@kafe.com' } }
    render(<ChangePinModal onClose={() => {}} />)
    type(screen.getByLabelText('Current PIN'), current)
    type(screen.getByLabelText('New PIN'), next)
    type(screen.getByLabelText('New PIN again'), repeat)
    fireEvent.submit(document.querySelector('form')!)
  }

  it('changes it and signs out other devices', async () => {
    change('1111', '4826')
    await screen.findByRole('status')
    expect(password).toBe('4826kafe')
    expect(db.client.auth.signOut).toHaveBeenCalledWith({ scope: 'others' })
  })
  it.each([
    ['9999', '4826', '4826', /current PIN is wrong/],
    ['1111', '482', '482', /4 digits/],
    ['1111', '4826', '4827', /don't match/],
    ['1111', '1111', '1111', /haven't been using/],
  ])('refuses %s → %s / %s', async (current, next, repeat, text) => {
    change(current, next, repeat)
    expect((await screen.findByRole('alert')).textContent).toMatch(text)
    expect(password).toBe('1111kafe')
  })
})
