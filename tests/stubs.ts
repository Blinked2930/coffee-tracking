import { fakeSupabase, type Tables } from './fakeSupabase'

/** What the notification functions see instead of Deno, Supabase and web push. */
export const world = {
  handler: null as null | ((req: Request) => Promise<Response>),
  tables: {} as Tables,
  sent: [] as { to: string; title: string; body: string }[],
  broken: [] as string[],
}

export const serve = (fn: any) => { world.handler = fn }
export const createClient = () => fakeSupabase(world.tables)
export default {
  setVapidDetails: () => {},
  sendNotification: async (sub: { endpoint: string }, payload: string) => {
    if (world.broken.includes(sub.endpoint)) throw new Error('expired')
    const { title, body } = JSON.parse(payload)
    world.sent.push({ to: sub.endpoint, title, body })
  },
}
