// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { AuthRetryableFetchError } from '@supabase/supabase-js'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeSupabase, type Tables } from './fakeSupabase'

const db = vi.hoisted(() => ({ client: null as any }))
vi.mock('../src/lib/supabase', () => ({
  supabase: new Proxy({}, { get: (_, key) => db.client[key] }),
}))
vi.mock('../src/components/InstallPrompt', () => ({ default: () => null }))
vi.mock('../src/components/LeaderboardAnnouncement', () => ({ default: () => null }))
vi.mock('../src/components/Layout', () => ({ default: () => <p>Inside Kafe</p> }))

import App from '../src/App'
import ChangePinModal from '../src/components/ChangePinModal'
import Login from '../src/components/Login'
import { LanguageProvider } from '../src/contexts/LanguageContext'

const ana = { id: 'ana', name: 'Ana', username: 'ana', created_at: '2026-01-01T00:00:00Z' }
let tables: Tables
let session: { data: { session: unknown }; error: unknown }
let password: string
let onAuth: (event: string) => void
let auth: any

beforeEach(() => {
  localStorage.clear()
  tables = { users: [{ ...ana }], kafes: [] }
  session = { data: { session: {} }, error: null }
  password = '1234kafe'
  auth = {
    getSession: vi.fn(async () => session),
    onAuthStateChange: (fn: any) => { onAuth = fn; return { data: { subscription: { unsubscribe() {} } } } },
    signInWithPassword: vi.fn(async (p: any) => ({ error: p.password === password ? null : { status: 400 } })),
    signUp: vi.fn(async () => ({ data: { user: { id: 'new' } }, error: null })),
    updateUser: vi.fn(async (p: any) => { password = p.password; return { error: null } }),
    signOut: vi.fn(async () => ({ error: null })),
  }
  const fake = fakeSupabase(tables)
  const from = (t: string) => { const q = fake.from(t); q.range = () => q; return q }
  db.client = { ...fake, from, auth }
})
afterEach(cleanup)

describe('Saved accounts', () => {
  const saveOld = () => {
    localStorage.setItem('kafe_user', JSON.stringify({ ...ana, pin: '1234' }))
    localStorage.setItem('kafe_users_cache', JSON.stringify([{ ...ana, pin: '1234' }, { id: 'ben', name: 'Ben', pin: '5678' }]))
  }
  it('removes PINs that earlier versions saved, and keeps you logged in', async () => {
    saveOld()
    render(<LanguageProvider><App /></LanguageProvider>)
    await waitFor(() => expect(auth.getSession).toHaveBeenCalled())
    expect(screen.getByText('Inside Kafe')).toBeTruthy()
    expect(JSON.stringify({ ...localStorage })).not.toMatch(/pin|1234|5678/)
    expect(JSON.parse(localStorage.getItem('kafe_user')!)).toEqual(ana)
  })
  it('asks for the PIN again when the session has ended', async () => {
    saveOld()
    session = { data: { session: null }, error: null }
    render(<LanguageProvider><App /></LanguageProvider>)
    await screen.findByText('Welcome Back')
    expect(localStorage.getItem('kafe_user')).toBeNull()
  })
  it('keeps you in when the session only failed to refresh offline', async () => {
    saveOld()
    session = { data: { session: null }, error: new AuthRetryableFetchError('offline', 0) }
    render(<LanguageProvider><App /></LanguageProvider>)
    await new Promise((r) => setTimeout(r, 20))
    expect(screen.getByText('Inside Kafe')).toBeTruthy()
  })
  it('goes back to the login when the server logs this device out', async () => {
    saveOld()
    render(<LanguageProvider><App /></LanguageProvider>)
    onAuth('SIGNED_OUT')
    await screen.findByText('Welcome Back')
  })
})

describe('Login', () => {
  const pin = () => screen.getByPlaceholderText('••••••')
  it('still takes an older 4-digit PIN', async () => {
    const onLogin = vi.fn()
    render(<Login users={[ana]} onLogin={onLogin} />)
    fireEvent.change(screen.getByPlaceholderText('e.g. @emmett'), { target: { value: 'ana' } })
    fireEvent.change(pin(), { target: { value: '1234' } })
    fireEvent.submit(pin())
    await waitFor(() => expect(onLogin).toHaveBeenCalledWith(ana))
  })
  it('wants 6 digits for a new account, and stores no PIN with it', async () => {
    const onLogin = vi.fn()
    render(<Login users={[]} onLogin={onLogin} />)
    fireEvent.click(screen.getByText('New here? Come join!'))
    fireEvent.change(screen.getByPlaceholderText('e.g. Emmett Frett'), { target: { value: 'Dea' } })
    fireEvent.change(screen.getByPlaceholderText('emmett'), { target: { value: 'dea' } })
    fireEvent.change(pin(), { target: { value: '1234' } })
    fireEvent.submit(pin())
    expect(screen.getByText('PIN too short')).toBeTruthy()
    expect(auth.signUp).not.toHaveBeenCalled()
    fireEvent.change(pin(), { target: { value: '246810' } })
    fireEvent.submit(pin())
    await waitFor(() => expect(onLogin).toHaveBeenCalled())
    expect(onLogin.mock.calls[0][0]).not.toHaveProperty('pin')
    expect(tables.users.find((u) => u.id === 'new')).not.toHaveProperty('pin')
  })
})

describe('Change PIN', () => {
  const fill = (current: string, next: string, again = next) => {
    render(<ChangePinModal user={ana} onClose={() => {}} />)
    const set = (label: RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } })
    set(/Current PIN/, current); set(/New PIN \(/, next); set(/New PIN again/, again)
    fireEvent.click(screen.getByText('Save new PIN'))
  }
  it('changes it and logs out other devices', async () => {
    fill('1234', '246810')
    await screen.findByRole('status')
    expect(password).toBe('246810kafe')
    expect(auth.signOut).toHaveBeenCalledWith({ scope: 'others' })
  })
  it.each([
    ['a wrong current PIN', '9999', '246810', '246810', /current PIN is wrong/],
    ['two different new PINs', '1234', '246810', '246811', /don't match/],
    ['a short PIN', '1234', '4321', '4321', /needs 6 digits/],
  ])('refuses %s', async (_, current, next, again, message) => {
    fill(current, next, again)
    expect((await screen.findByRole('alert')).textContent).toMatch(message)
    expect(auth.updateUser).not.toHaveBeenCalled()
  })
})
