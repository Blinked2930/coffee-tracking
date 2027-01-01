type Row = Record<string, any>
export type Tables = Record<string, Row[]>

/** A tiny stand-in for the parts of Supabase the app uses. It works on plain arrays. */
export function fakeSupabase(tables: Tables) {
  const from = (table: string) => {
    let filters: ((r: Row) => boolean)[] = []
    let act: 'select' | 'delete' | 'update' = 'select'
    let patch: Row = {}
    let sort: ((a: Row, b: Row) => number) | null = null
    let single = false
    const all = () => (tables[table] ??= [])
    const is = (col: string, value: unknown) => (r: Row) => r[col] === value

    const run = () => {
      const hits = all().filter((r) => filters.every((f) => f(r)))
      if (act === 'delete') tables[table] = all().filter((r) => !hits.includes(r))
      if (act === 'update') hits.forEach((r) => Object.assign(r, patch))
      const rows = sort ? [...hits].sort(sort) : hits
      return { data: single ? rows[0] ?? null : rows, error: null, count: rows.length }
    }
    const q: any = {
      select: () => q,
      delete: () => { act = 'delete'; return q },
      update: (p: Row) => { act = 'update'; patch = p; return q },
      insert: (r: Row) => { all().push({ id: `new-${all().length}`, ...r }); return Promise.resolve({ error: null }) },
      eq: (c: string, v: unknown) => { filters.push(is(c, v)); return q },
      in: (c: string, v: unknown[]) => { filters.push((r) => v.includes(r[c])); return q },
      gte: (c: string, v: string) => { filters.push((r) => r[c] >= v); return q },
      // Reads "a.eq.1,b.eq.2", as the real one does.
      or: (text: string) => {
        const any = text.split(',').map((p) => { const [c, op, v] = p.split('.'); if (op !== 'eq') throw new Error(op); return is(c, v) })
        filters.push((r) => any.some((f) => f(r)))
        return q
      },
      order: (c: string, { ascending = true } = {}) => { sort = (a, b) => (a[c] < b[c] ? -1 : 1) * (ascending ? 1 : -1); return q },
      limit: () => q,
      range: () => q,
      single: () => { single = true; return q },
      then: (ok: any, no: any) => Promise.resolve().then(run).then(ok, no),
    }
    return q
  }
  const channel: any = { on: () => channel, subscribe: () => channel }
  return { from, channel: () => channel, removeChannel: () => {} }
}
