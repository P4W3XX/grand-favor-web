import { accountName, ICONS, type Goal, type Item, type LngLat, type Past, type Person, type Profile, type Relation, type Shop, type State, type Task } from './logic.ts'

// Zamiana danych strony na wiersze w bazie i z powrotem. Tabele: supabase/migrations.
export type ProfileRow = Profile & { id: string }
export type ContactRow = { id: string; friend: string | null; name: string; relation: Relation; hearts: number; status: 'accepted' | 'sent' | 'received' }
export type TaskRow = { id: string; owner: string; doer: string | null; data: Record<string, unknown>; seen: boolean; state: 'open' | 'done' | 'refused'; news_by: string | null }
export type HistoryRow = { id: string; data: Record<string, unknown>; done_at: string }
/** Wiadomość do pokazania raz: ktoś zlecił, zrobił albo odrzucił zadanie. */
export type News = { id: string; kind: 'new' | 'done' | 'refused'; who: string; title: string }

const text = (value: unknown, max: number) => (typeof value === 'string' ? value.slice(0, max) : '')
const number = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? value : undefined)
const list = (value: unknown) => (Array.isArray(value) ? value : []).filter((x): x is Record<string, unknown> => !!x && typeof x === 'object' && typeof x.id === 'string')
const place = (value: unknown): LngLat | null => (Array.isArray(value) && value.length === 2 && Math.abs(number(value[0]) ?? 999) <= 180 && Math.abs(number(value[1]) ?? 999) <= 85 ? [value[0], value[1]] : null)

/** Zadanie mogła zapisać inna osoba, więc przepuszcza tylko pola o właściwym kształcie. */
export function taskFrom(id: string, data: Record<string, unknown>): Task {
  const goal = data.goal as Goal | undefined, target = number(goal?.target)
  return {
    id, title: text(data.title, 60) || 'Zadanie', text: text(data.text, 240), at: place(data.at), doer: text(data.doer, 60) || null, fan: text(data.fan, 60) || null,
    ...(Array.isArray(data.items) && { items: list(data.items).map((i): Item => ({ id: i.id as string, text: text(i.text, 2000), done: i.done === true, ...(typeof i.shop === 'string' && { shop: i.shop }) })) }),
    ...(Array.isArray(data.shops) && { shops: list(data.shops).flatMap((s): Shop[] => { const at = place(s.at); return at ? [{ id: s.id as string, name: text(s.name, 80), at }] : [] }) }),
    ...(target && target > 0 && { goal: { now: number(goal!.now) ?? 0, target, unit: text(goal!.unit, 12) } }),
    ...(data.big === true && { big: true }),
    ...(typeof data.icon === 'string' && Object.hasOwn(ICONS, data.icon) && { icon: data.icon as Task['icon'] }),
  }
}

/** Zadanie otwarte z linku. from i emoji: kto je zleca, fan: kto to doceni */
export type LinkedTask = { task: Task; from: string; emoji: string; fan?: string }
export const linkedFrom = (row: { data: Record<string, unknown>; from: string; emoji: string; fan: string | null }): LinkedTask => ({ task: taskFrom('link', row.data), from: row.from, emoji: row.emoji, ...(row.fan && { fan: row.fan }) })

/** Wszystko z serwera na stan strony. history: brak = serwer jej nie podał, więc zostaje ta z przeglądarki */
export function stateFrom(me: string, profiles: ProfileRow[], contacts: ContactRow[], tasks: TaskRow[], history?: HistoryRow[]): Pick<State, 'people' | 'tasks' | 'profile' | 'history'> & { news: News[] } {
  const known = (id: string | null) => profiles.find((p) => p.id === id)
  const people = contacts.map(({ id, friend, name, relation, hearts, status }): Person => {
    // do zgody baza nie pokazuje profilu, a zaproszenie ma w nazwie sam nick
    const them = known(friend) ?? (status === 'sent' && name.startsWith('@') ? { first: '', last: '', nick: name.slice(1), emoji: '' } : undefined), real = them && { real: `${them.first} ${them.last}`.trim(), nick: them.nick }
    return {
      id, relation, hearts, name: name || accountName(real ?? {}),
      ...(friend && { user: friend }), ...real, ...(them?.emoji && { emoji: them.emoji }), ...(status !== 'accepted' && { status }),
    }
  })
  const person = (user: string | null) => people.find((p) => p.user === user && user)
  const news: News[] = []
  const open = tasks.flatMap((row): Task[] => {
    const task = taskFrom(row.id, row.data), tellAbout = (kind: News['kind'], user: string | null) => news.push({ id: row.id, kind, who: (person(user) ?? people.find((p) => p.id === task.doer))?.name ?? 'Ktoś', title: task.title })
    if (row.owner !== me) {
      const from = person(row.owner)
      if (!row.seen) tellAbout('new', row.owner)
      // Bliska osoba, która zleca, od razu doceni zrobione zadanie.
      return [{ ...task, doer: null, fan: from && from.relation !== 'friend' ? from.id : null, ...(from && { from: from.id }), ...(!row.seen && { fresh: true }) }]
    }
    if (row.state !== 'open') tellAbout(row.state, row.news_by)
    return row.state === 'done' ? [] : [task]
  })
  const mine = known(me)
  const past = history?.map(({ id, data, done_at }): Past => ({ ...taskFrom(id, data), ...(typeof data.from === 'string' && { from: data.from }), doneAt: Date.parse(done_at) }))
  return { people, tasks: open, news, ...(past && { history: past }), ...(mine && { profile: { nick: mine.nick, first: mine.first, last: mine.last, emoji: mine.emoji } }) }
}

export type Change =
  | { do: 'addPerson' | 'setPerson'; id: string; row: Partial<Pick<ContactRow, 'name' | 'relation' | 'hearts'>> }
  | { do: 'removePerson'; id: string }
  | { do: 'saveTask'; id: string; before: object | null; after: object }
  | { do: 'endTask'; id: string; done: boolean }

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
const taskData = (task: Task) => { const data: Partial<Task> = { ...task }; delete data.id; delete data.from; delete data.fresh; return data }

/** Co trzeba wysłać po zmianie stanu. Nowe osoby idą przed zadaniami, a usuwane po nich. */
export function changes(before: Pick<State, 'people' | 'tasks'>, after: Pick<State, 'people' | 'tasks'>, doneId?: string): Change[] {
  const was = <T extends { id: string }>(all: T[], id: string) => all.find((x) => x.id === id)
  return [
    ...after.people.flatMap((p): Change[] => {
      const old = was(before.people, p.id)
      if (!old) return [{ do: 'addPerson', id: p.id, row: { name: p.name, relation: p.relation, hearts: p.hearts } }]
      const row = { ...(old.name !== p.name && { name: p.user && p.name === accountName(p) ? '' : p.name }), ...(old.relation !== p.relation && { relation: p.relation }), ...(old.hearts !== p.hearts && { hearts: p.hearts }) }
      return Object.keys(row).length ? [{ do: 'setPerson', id: p.id, row }] : []
    }),
    ...after.tasks.flatMap((t): Change[] => {
      const old = was(before.tasks, t.id)
      return old && same(old, t) ? [] : [{ do: 'saveTask', id: t.id, before: old ? taskData(old) : null, after: taskData(t) }]
    }),
    ...before.tasks.filter((t) => !was(after.tasks, t.id)).map((t): Change => ({ do: 'endTask', id: t.id, done: t.id === doneId })),
    ...before.people.filter((p) => !was(after.people, p.id)).map((p): Change => ({ do: 'removePerson', id: p.id })),
  ]
}
