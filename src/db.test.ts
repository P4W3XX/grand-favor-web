import { PGlite } from '@electric-sql/pglite'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { test } from 'node:test'
import { tempNick } from './logic.ts'

const [ANIA, BARTEK, OBCY] = ['a', 'b', 'c'].map((x) => `${x.repeat(8)}-0000-4000-8000-000000000000`)

/** Prawdziwy Postgres w pamięci, z tym, co Supabase daje od siebie. */
async function database() {
  const db = await PGlite.create()
  await db.exec(`
    create role anon; create role authenticated;
    create schema auth; create schema realtime; grant usage on schema public, auth, realtime to anon, authenticated;
    create table auth.users (id uuid primary key, raw_user_meta_data jsonb, encrypted_password text);
    create table auth.identities (user_id uuid, provider text); create table auth.sessions (user_id uuid);
    alter default privileges in schema public grant all on tables to anon, authenticated; alter default privileges in schema public grant execute on functions to anon, authenticated;
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
    create table realtime.messages (topic text, extension text, event text, private boolean);
    alter table realtime.messages enable row level security; grant select on realtime.messages to authenticated;
    create function realtime.topic() returns text language sql stable as $$ select current_setting('test.topic', true) $$;
    create function realtime.send(payload jsonb, event text, topic text, private boolean) returns void language sql as $$ insert into realtime.messages values (topic, 'broadcast', event, private) $$;`)
  const folder = new URL('../supabase/migrations/', import.meta.url)
  for (const file of readdirSync(folder).sort()) await db.exec(readFileSync(new URL(file, folder), 'utf8'))
  for (const [id, nick] of [[ANIA, 'ania'], [BARTEK, 'bartek'], [OBCY, 'obcy']]) await db.query('insert into auth.users values ($1, $2)', [id, { nick, emoji: 'https://zly.pl/x.png' }])
  /** Zapytanie jako ta osoba. */
  const as = async <T = Record<string, unknown>>(uid: string, sql: string, params: unknown[] = []) => db.transaction(async (tx) => {
    await tx.query(`select set_config('test.uid', $1, true)`, [uid])
    await tx.exec(`set local role ${uid ? 'authenticated' : 'anon'}`)
    return (await tx.query<T>(sql, params)).rows
  })
  const friends = async () => {
    await as(ANIA, `select invite('bartek', 'friend')`)
    const [row] = await as<{ id: string }>(BARTEK, 'select id from contacts')
    await as(BARTEK, `select accept($1, 'family')`, [row.id])
    return (await as<{ id: string }>(ANIA, 'select id from contacts'))[0].id
  }
  const save = (uid: string, id: string, before: object | null, after: object) => as(uid, 'select save_task($1, $2, $3)', [id, before, after])
  const data = async (uid: string, id: string) => (await as<{ data: Record<string, never> }>(uid, 'select data from tasks where id = $1', [id]))[0]?.data as Record<string, unknown> | undefined
  return { db, as, friends, save, data }
}
const list = (...done: string[]) => ({ title: 'Zakupy', doer: null as string | null, items: ['chleb', 'mleko'].map((id) => ({ id, text: id, done: done.includes(id) })) })

test('baza: zaproszenie wymaga zgody, a zadania dostaje tylko znajomy', async () => {
  const { as, save, data } = await database()
  await as(ANIA, `select invite('bartek', 'friend')`)
  const [mine] = await as<{ id: string; status: string }>(ANIA, 'select * from contacts')
  assert.equal(mine.status, 'sent')
  await save(ANIA, 't1', null, { ...list(), doer: mine.id })
  assert.equal(await data(BARTEK, 't1'), undefined) // jeszcze się nie zgodził
  await assert.rejects(as(ANIA, `update contacts set status = 'accepted'`)) // i nie da się tego obejść
  await assert.rejects(as(ANIA, `insert into contacts (owner, friend) values ($1, $2)`, [ANIA, OBCY]))
  const [theirs] = await as<{ id: string }>(BARTEK, 'select id from contacts')
  await as(BARTEK, `select accept($1, 'family')`, [theirs.id])
  assert.deepEqual((await as(ANIA, 'select status, relation from contacts'))[0], { status: 'accepted', relation: 'friend' })
  await save(ANIA, 't2', null, { ...list(), doer: mine.id })
  assert.ok(await data(BARTEK, 't2'))
  assert.equal(await data(OBCY, 't2'), undefined)
  await assert.rejects(as(ANIA, `select invite('bartek', 'friend')`), /already/)
  await assert.rejects(as(ANIA, `select invite('nikt', 'friend')`), /nobody/)
  await assert.rejects(as(ANIA, `select invite('ania', 'friend')`), /self/)
})

test('baza: dwie osoby odhaczają naraz i nic nie ginie', async () => {
  const { friends, save, data } = await database()
  const bartek = await friends()
  const start = { ...list(), doer: bartek, goal: { now: 10, target: 100, unit: 'zł' } }
  await save(ANIA, 't', null, start)
  await save(ANIA, 't', start, { ...start, items: [...list('chleb').items, { id: 'ser', text: 'ser', done: false }], goal: { ...start.goal, now: 20 } })
  await save(BARTEK, 't', start, { ...start, title: 'Zmieniony', items: list('mleko').items, goal: { ...start.goal, now: 15.5 } }) // nie widział jeszcze zmian Ani
  const now = (await data(ANIA, 't'))! as typeof start
  assert.deepEqual(now.items.map((i) => [i.id, i.done]), [['chleb', true], ['mleko', true], ['ser', false]])
  assert.equal(now.goal.now, 25.5)
  assert.equal(now.title, 'Zakupy') // tytuł zmienia tylko właściciel
  await save(ANIA, 't', now, { ...now, items: now.items.slice(1) })
  assert.deepEqual(((await data(BARTEK, 't')) as typeof start).items.map((i) => i.id), ['mleko', 'ser'])
})

test('baza: obcy niczego nie zmieni ani nie podejrzy', async () => {
  const { as, friends, save, data } = await database()
  await friends()
  await save(ANIA, 't', null, list())
  await assert.rejects(save(OBCY, 't', list(), list('chleb')), /forbidden/)
  await as(OBCY, `select end_task('t', true)`)
  await as(OBCY, `select read_news(array['t'])`)
  assert.ok(await data(ANIA, 't'))
  await assert.rejects(as(ANIA, `insert into tasks (id, owner, data) values ('x', $1, '{}')`, [BARTEK]))
  await assert.rejects(as(BARTEK, `delete from tasks`))
  assert.deepEqual(await as(OBCY, 'select nick from profiles'), [{ nick: 'obcy' }])
  await as(OBCY, `update profiles set first = 'Zły'`)
  assert.deepEqual(await as(ANIA, `select nick, emoji from profiles where first = '' order by nick`), [{ nick: 'ania', emoji: '' }, { nick: 'bartek', emoji: '' }])
  await assert.rejects(as(ANIA, `update profiles set emoji = 'https://zly.pl/x.png'`))
  await assert.rejects(as('', 'select * from tasks'))
  await assert.rejects(as('', `select save_task('y', null, '{}')`))
  assert.deepEqual(await as('', `select nick_free('ania') a, nick_free('nowy') b`), [{ a: false, b: true }])
})

test('baza: właściciel dowiaduje się o zrobionym i odrzuconym', async () => {
  const { as, friends, save, data } = await database()
  const bartek = await friends()
  await as(ANIA, `insert into contacts (owner, id, name, relation) values ($1, 'mama', 'Mama', 'family')`, [ANIA])
  for (const id of ['zrobi', 'odrzuci']) await save(ANIA, id, null, { ...list(), doer: bartek, fan: 'mama' })
  await as(BARTEK, `select read_news(array['zrobi'])`)
  assert.deepEqual(await as(BARTEK, 'select id, seen from tasks order by id'), [{ id: 'odrzuci', seen: false }, { id: 'zrobi', seen: true }])
  await as(BARTEK, `select end_task('zrobi', true)`)
  await as(BARTEK, `select end_task('odrzuci', false)`)
  assert.deepEqual(await as(BARTEK, 'select id from tasks'), [])
  assert.deepEqual(await as(ANIA, 'select id, state, news_by from tasks order by id'), [{ id: 'odrzuci', state: 'refused', news_by: BARTEK }, { id: 'zrobi', state: 'done', news_by: BARTEK }])
  assert.deepEqual(await as(ANIA, `select hearts from contacts where id = 'mama'`), [{ hearts: 1 }])
  await as(ANIA, `select read_news(array['zrobi', 'odrzuci'])`)
  assert.deepEqual(await as(ANIA, 'select id, state from tasks'), [{ id: 'odrzuci', state: 'open' }])
  assert.equal((await data(ANIA, 'odrzuci'))!.doer, null)
  await save(ANIA, 'zrobi', list(), list('chleb')) // spóźniony zapis nie wskrzesza zadania
  assert.equal(await data(ANIA, 'zrobi'), undefined)
})

test('baza: historia zostaje u zlecającego i u robiącego, a nie widzi jej nikt inny', async () => {
  const { as, friends, save } = await database()
  const bartek = await friends()
  const [ania] = await as<{ id: string }>(BARTEK, 'select id from contacts')
  const shops = [{ id: 's', name: 'Sklep', at: [21, 52] }]
  await save(ANIA, 'wspolne', null, { ...list(), text: 'sekret', at: null, shops, doer: bartek })
  await as(BARTEK, `select end_task('wspolne', true)`)
  await as(BARTEK, `select end_task('wspolne', true)`) // drugie kliknięcie nic nie dodaje
  assert.deepEqual(await as(ANIA, 'select id, data from history'), [{ id: 'wspolne', data: { title: 'Zakupy', at: [21, 52], doer: bartek } }])
  assert.deepEqual(await as(BARTEK, 'select id, data from history'), [{ id: 'wspolne', data: { title: 'Zakupy', at: [21, 52], from: ania.id, fan: ania.id } }]) // Ania to dla Bartka rodzina
  await as(ANIA, `insert into contacts (owner, id, name) values ($1, 'mama', 'Mama')`, [ANIA])
  for (const id of ['moje', 'usuniete', 'odrzucone', 'z-linku']) await save(ANIA, id, null, { ...list(), doer: id === 'odrzucone' ? bartek : id === 'z-linku' ? 'mama' : null })
  const [{ k }] = await as<{ k: string }>(ANIA, `select share_task('z-linku') k`)
  await as('', 'select link_done($1)', [k])
  await as(ANIA, `select end_task('moje', true)`)
  await as(ANIA, `select end_task('usuniete', false)`)
  await as(BARTEK, `select end_task('odrzucone', false)`)
  assert.deepEqual((await as<{ id: string }>(ANIA, 'select id from history order by id')).map((r) => r.id), ['moje', 'wspolne', 'z-linku'])
  assert.deepEqual(await as(OBCY, 'select id from history'), [])
  await assert.rejects(as('', 'select id from history'))
  await assert.rejects(as(ANIA, `insert into history (owner, id, data) values ($1, 'x', '{}')`, [BARTEK]))
  await as(ANIA, 'delete from history')
  assert.deepEqual((await as(BARTEK, 'select id from history')).length, 1)
})

test('baza: konto z Google dostaje tymczasowy nick oraz imię i nazwisko', async () => {
  const { db } = await database()
  const add = async (id: string, data: object | null) => {
    await db.query('insert into auth.users values ($1, $2)', [id, data])
    return (await db.query<{ nick: string; first: string; last: string }>('select nick, first, last from profiles where id = $1', [id])).rows[0]
  }
  const id = (x: string) => `${x.repeat(8)}-0000-4000-8000-000000000000`
  const jan = await add(id('d'), { full_name: 'Jan Maria Kowalski', avatar_url: 'https://x.pl/a.png' })
  assert.deepEqual(jan, { nick: 'graczdddddddd00', first: 'Jan', last: 'Maria Kowalski' })
  assert.deepEqual([tempNick(jan.nick), tempNick('gracz'), tempNick('kuba')], [true, false, false])
  assert.deepEqual(await add(id('e'), { name: 'Madonna' }), { nick: 'graczeeeeeeee00', first: 'Madonna', last: '' })
  assert.deepEqual(await add(id('f'), null), { nick: 'graczffffffff00', first: '', last: '' })
  await assert.rejects(add(id('1'), { nick: 'ania' })) // zajęty nick dalej nie przechodzi
})

test('baza: nick jest unikatowy', async () => {
  const { as } = await database()
  await assert.rejects(as(BARTEK, `update profiles set nick = 'ania'`), { code: '23505' })
  await assert.rejects(as(BARTEK, `update profiles set nick = 'Ania'`), { code: '23514' }) // wielkie litery nie obejdą zakazu
  await as(BARTEK, `update profiles set nick = 'bartek2'`)
  assert.deepEqual(await as(BARTEK, 'select nick from profiles'), [{ nick: 'bartek2' }])
  await as(ANIA, `update profiles set nick = 'bartek'`) // zwolniony nick można wziąć
})

test('baza: usunięcie znajomego i konta, znaki na żywo', async () => {
  const { db, as, friends, save, data } = await database()
  const bartek = await friends()
  await save(ANIA, 'dla-b', null, { ...list(), doer: bartek })
  await save(ANIA, 'moje', null, { ...list(), fan: bartek })
  await db.exec('delete from realtime.messages')
  await as(BARTEK, 'delete from contacts')
  assert.deepEqual(await as(ANIA, 'select id from contacts'), [])
  assert.equal(await data(ANIA, 'dla-b'), undefined)
  assert.equal((await data(ANIA, 'moje'))!.fan, null)
  const topics = (await db.query<{ topic: string }>('select distinct topic from realtime.messages where private order by 1')).rows.map((r) => r.topic)
  assert.deepEqual(topics, [`user:${ANIA}`, `user:${BARTEK}`])
  const hears = (uid: string, topic: string) => db.transaction(async (tx) => {
    await tx.query(`select set_config('test.uid', $1, true), set_config('test.topic', $2, true)`, [uid, topic])
    await tx.exec('set local role authenticated')
    return (await tx.query('select from realtime.messages')).rows.length > 0
  })
  assert.equal(await hears(ANIA, `user:${ANIA}`), true)
  assert.equal(await hears(OBCY, `user:${ANIA}`), false)
  await as(ANIA, 'select delete_account()')
  assert.equal((await db.query('select from tasks')).rows.length, 0)
  assert.equal((await db.query('select from auth.users')).rows.length, 2)
})

test('baza: link pokazuje jedno zadanie i pozwala je tylko zrobić', async () => {
  const { db, as, friends, save, data } = await database()
  const bartek = await friends()
  for (const [id, name] of [['mama', 'Mama'], ['tata', 'Tata']]) await as(ANIA, `insert into contacts (owner, id, name, relation) values ($1, $2, $3, 'family')`, [ANIA, id, name])
  const task = { ...list(), doer: 'mama', fan: 'tata', goal: { now: 10, target: 100, unit: 'zł' } }
  await save(ANIA, 't', null, task)
  await save(ANIA, 'inne', null, { ...list(), doer: bartek })
  const share = async (uid: string, id: string) => (await as<{ k: string | null }>(uid, 'select share_task($1) k', [id]))[0].k
  const open = async (k: string | null) => (await as<{ t: { data: typeof task; from: string; fan: string } | null }>('', 'select link_task($1) t', [k]))[0].t
  assert.equal(await share(OBCY, 't'), null)
  assert.equal(await share(ANIA, 'inne'), null) // Bartek ma konto
  await assert.rejects(as('', `select share_task('t')`))
  const k = await share(ANIA, 't')
  assert.equal(await share(ANIA, 't'), k) // drugi raz ten sam link
  assert.deepEqual(await open(k), { data: { title: task.title, items: task.items, goal: task.goal }, from: '@ania', emoji: '', fan: 'Tata' })
  assert.equal(await open(ANIA), null)

  await db.exec('delete from realtime.messages')
  await as('', `select link_check($1, 'mleko', true), link_check($1, 'obce', true), link_add($1, 5.5), link_add($1, 'NaN')`, [k])
  assert.deepEqual((await db.query('select distinct topic from realtime.messages')).rows, [{ topic: `user:${ANIA}` }])
  const now = (await data(ANIA, 't'))! as typeof task
  assert.deepEqual(now, { ...task, items: list('mleko').items, goal: { ...task.goal, now: 15.5 } })

  await save(ANIA, 't', now, { ...now, doer: 'tata' }) // inna osoba, więc stary link gaśnie
  assert.equal(await open(k), null)
  const next = await share(ANIA, 't')
  assert.notEqual(next, k)
  assert.deepEqual(await as('', 'select link_done($1) old, link_done($2) new', [k, next]), [{ old: false, new: true }])
  assert.deepEqual(await as('', 'select link_done($1) again', [next]), [{ again: false }])
  assert.equal(await open(next), null)
  assert.deepEqual(await as(ANIA, `select state, news_by from tasks where id = 't'`), [{ state: 'done', news_by: null }])
  assert.deepEqual(await as(ANIA, `select hearts from contacts where id = 'tata'`), [{ hearts: 1 }])
})

test('baza: samo zaproszenie nie zdradza imienia i nazwiska', async () => {
  const { db, as } = await database()
  await db.query(`update profiles set first = 'Bartosz', last = 'Tajny' where id = $1`, [BARTEK])
  const sees = () => as(ANIA, `select first, last from profiles where id = $1`, [BARTEK])
  const name = async () => (await as<{ name: string }>(ANIA, 'select name from contacts'))[0].name
  await as(ANIA, `select invite('bartek', 'friend')`)
  assert.deepEqual(await sees(), [])
  assert.equal(await name(), '@bartek')
  assert.equal((await as(BARTEK, `select from profiles where id = $1`, [ANIA])).length, 1) // zaproszony widzi, kto pyta
  await as(BARTEK, `select accept(id, 'friend') from contacts`)
  assert.deepEqual(await sees(), [{ first: 'Bartosz', last: 'Tajny' }])
  assert.equal(await name(), '')
})

test('baza: obcy nie zapcha bazy', async () => {
  const { db, as, save } = await database()
  const fill = (sql: string) => as(OBCY, `${sql} from generate_series(1, 500) g`)
  await fill(`select save_task('q' || g, null, '{"title": "x"}')`)
  await assert.rejects(save(OBCY, 'za-duzo', null, list()), /limit/)
  await save(OBCY, 'q1', { title: 'x' }, { title: 'nowy' }) // zmieniać dalej można
  await save(ANIA, 't', null, list()) // i nie szkodzi to innym
  await fill(`insert into contacts (owner, id) select '${OBCY}', g`)
  await assert.rejects(as(OBCY, `insert into contacts (owner, id) values ('${OBCY}', 'x')`), /limit/)
  await as(OBCY, `delete from contacts`)
  await db.exec(`insert into auth.users select gen_random_uuid(), jsonb_build_object('nick', 'ofiara' || g) from generate_series(1, 51) g`)
  await as(OBCY, `select invite('ofiara' || g, 'friend') from generate_series(1, 50) g`)
  await assert.rejects(as(OBCY, `select invite('ofiara51', 'friend')`), /limit/)

  const same = (n: number) => JSON.stringify(Array(n).fill({ id: 'x' }))
  assert.equal((await db.query<{ n: number }>('select jsonb_array_length(merge_list($1, $2, $3)) n', [same(60), same(60), same(61)])).rows[0].n, 60)
  await as(OBCY, `select end_task('q' || g, true) from generate_series(2, 250) g`)
  assert.equal((await as(OBCY, 'select from history')).length, 200)
  await save(ANIA, 'dlugi', null, { title: 'x'.repeat(50000), icon: 'y'.repeat(5000), at: Array(900).fill(1), big: 'z'.repeat(900) })
  await as(ANIA, `select end_task('dlugi', true)`)
  assert.deepEqual((await as(ANIA, 'select data from history')), [{ data: { title: 'x'.repeat(60), icon: 'y'.repeat(60) } }])
})

test('baza: konto założone na cudzy e-mail przejmuje właściciel z Google', async () => {
  const { db } = await database()
  await db.exec(`update auth.users set encrypted_password = 'hasło'; insert into auth.sessions select id from auth.users`)
  const link = (id: string, provider: string) => db.query('insert into auth.identities values ($1, $2)', [id, provider])
  await link(BARTEK, 'email')
  await link(ANIA, 'google')
  assert.deepEqual((await db.query('select u.encrypted_password p, s.user_id is not null s from auth.users u left join auth.sessions s on s.user_id = u.id order by u.id')).rows,
    [{ p: null, s: false }, { p: 'hasło', s: true }, { p: 'hasło', s: true }])
})

/** Grupa Ani z Bartkiem, który przyjął zaproszenie. */
async function crew() {
  const base = await database(), { as, friends } = base
  const bartek = await friends()
  const [{ g }] = await as<{ g: string }>(ANIA, `select save_group(null, ' Dom ', $1) g`, [[bartek]])
  await as(BARTEK, 'select join_group($1)', [g])
  return { ...base, bartek, g, roles: async () => (await base.db.query<{ r: string }>(`select p.nick || ' ' || m.role r from members m join profiles p on p.id = m.member order by 1`)).rows.map((row) => row.r) }
}

test('grupa: zaproszony widzi zadania i osoby dopiero po zgodzie', async () => {
  const { db, as, friends, save, data } = await database()
  const bartek = await friends()
  await as(ANIA, `insert into contacts (owner, id, name) values ($1, 'mama', 'Mama')`, [ANIA])
  const [{ g }] = await as<{ g: string }>(ANIA, `select save_group(null, ' Dom ', $1) g`, [[bartek, 'mama']]) // Mama nie ma konta
  await save(ANIA, 't', null, { ...list(), group: g })
  assert.deepEqual(await as(BARTEK, 'select name from groups'), [{ name: 'Dom' }])
  assert.deepEqual(await as(BARTEK, 'select member, role, invited_by from members'), [{ member: BARTEK, role: 'invited', invited_by: ANIA }])
  assert.equal(await data(BARTEK, 't'), undefined)
  await assert.rejects(save(BARTEK, 't', list(), list('chleb')), /forbidden/)
  await assert.rejects(save(BARTEK, 'x', null, { ...list(), group: g }), /forbidden/)
  await db.exec('delete from realtime.messages')
  await as(BARTEK, 'select join_group($1)', [g])
  assert.deepEqual((await db.query('select distinct topic from realtime.messages order by 1')).rows, [{ topic: `user:${ANIA}` }, { topic: `user:${BARTEK}` }])
  assert.ok(await data(BARTEK, 't'))
  assert.equal((await as(BARTEK, 'select from members')).length, 2)
  // Obcy nie wejdzie ani nie podejrzy.
  await as(OBCY, 'select join_group($1)', [g])
  for (const table of ['groups', 'members', 'tasks']) assert.deepEqual(await as(OBCY, `select * from ${table}`), [])
  await assert.rejects(save(OBCY, 'y', null, { ...list(), group: g }), /forbidden/)
  await assert.rejects(as(OBCY, `select save_group($1, 'Moja', '{}')`, [g]), /forbidden/)
  await assert.rejects(as(BARTEK, `select save_group($1, 'Moja', '{}')`, [g]), /forbidden/) // nazwę zmienia i zaprasza tylko Ania
  await assert.rejects(as(OBCY, `insert into members (group_id, member, role) values ($1, $2, 'member')`, [g, OBCY]))
  await assert.rejects(as(BARTEK, `update members set role = 'owner'`))
  await as(OBCY, 'select leave_group($1, $2)', [g, BARTEK])
  await as(BARTEK, 'select leave_group($1, $2)', [g, ANIA])
  await as(BARTEK, 'delete from groups')
  assert.equal((await as(ANIA, 'select from members')).length, 2)
  await assert.rejects(as('', 'select my_groups()'))
  await assert.rejects(as('', 'select * from groups'))
})

test('grupa: każdy dodaje, zmienia i kończy, a reszta się o tym dowiaduje', async () => {
  const { db, as, save, data, g, bartek } = await crew()
  const start = { ...list(), doer: bartek, fan: bartek, group: g, goal: { now: 10, target: 100, unit: 'zł' } }
  await save(ANIA, 't', null, start)
  assert.deepEqual([(await data(BARTEK, 't'))!.doer, (await data(BARTEK, 't'))!.fan, 'group' in (await data(BARTEK, 't'))!], [null, null, false])
  assert.deepEqual(await as(BARTEK, 'select owner, doer, group_id, seen_by from tasks'), [{ owner: ANIA, doer: null, group_id: g, seen_by: [ANIA] }])
  await as(BARTEK, `select read_news(array['t']), read_news(array['t'])`)
  assert.deepEqual(await as(BARTEK, 'select seen_by from tasks'), [{ seen_by: [ANIA, BARTEK] }])
  // Zmieniają naraz i nic nie ginie.
  await save(ANIA, 't', start, { ...start, items: list('chleb').items, goal: { ...start.goal, now: 20 } })
  await save(BARTEK, 't', start, { ...start, title: 'Od Bartka', items: list('mleko').items, goal: { ...start.goal, now: 15 } })
  const now = (await data(ANIA, 't'))! as typeof start
  assert.deepEqual([now.title, now.items.map((i) => i.done), now.goal.now], ['Od Bartka', [true, true], 25])
  assert.deepEqual(await as(ANIA, 'select owner from tasks'), [{ owner: ANIA }]) // dalej wiadomo, kto je dodał
  await save(BARTEK, 't', now, { ...now, title: 'Bez grupy', group: undefined }) // z grupy nie da się go wyjąć
  assert.equal((await data(ANIA, 't'))!.title, 'Bez grupy')
  await db.exec('delete from realtime.messages')
  await as(BARTEK, `select end_task('t', true)`)
  await as(ANIA, `select end_task('t', true)`) // drugie kliknięcie nic nie dodaje
  assert.deepEqual((await db.query('select distinct topic from realtime.messages order by 1')).rows, [{ topic: `user:${ANIA}` }, { topic: `user:${BARTEK}` }])
  assert.equal(await data(ANIA, 't'), undefined)
  const past = (uid: string) => as(uid, 'select data, news from history')
  const entry = { title: 'Bez grupy', group: { id: g, name: 'Dom' }, by: BARTEK }
  assert.deepEqual([await past(ANIA), await past(BARTEK)], [[{ data: entry, news: true }], [{ data: entry, news: false }]])
  await as(ANIA, `select read_news(array['t'])`)
  assert.equal((await past(ANIA))[0].news, false)
  await save(BARTEK, 'u', null, { ...list(), group: g })
  await as(ANIA, `select end_task('u', false)`) // usunięte znika bez śladu
  assert.deepEqual([await data(BARTEK, 'u'), (await past(BARTEK)).length], [undefined, 1])
})

test('grupa: własne zadanie można do niej przenieść, a cudzego nie', async () => {
  const { as, save, data, g, bartek } = await crew()
  await save(ANIA, 'moje', null, list())
  await save(ANIA, 'moje', list(), { ...list(), group: g })
  assert.ok(await data(BARTEK, 'moje'))
  assert.deepEqual(await as(ANIA, 'select seen_by from tasks'), [{ seen_by: [ANIA] }])
  await as(BARTEK, `select save_group(null, 'Praca', '{}')`)
  const [{ id: other }] = await as<{ id: string }>(BARTEK, `select id from groups where name = 'Praca'`)
  const given = { ...list(), doer: bartek }
  await save(ANIA, 'zlecone', null, given)
  await save(BARTEK, 'zlecone', given, { ...given, items: list('chleb').items, group: other })
  assert.deepEqual(await as(ANIA, `select group_id, doer from tasks where id = 'zlecone'`), [{ group_id: null, doer: BARTEK }])
  await save(BARTEK, 'moje', list(), { ...list(), title: 'x', group: other }) // ani między grupami
  assert.deepEqual(await as(ANIA, `select group_id, data->>'title' as title from tasks where id = 'moje'`), [{ group_id: g, title: 'x' }])
})

test('grupa: najwyżej 5 osób i 20 grup', async () => {
  const { db, as } = await database()
  await db.exec(`insert into auth.users select gen_random_uuid(), jsonb_build_object('nick', 'osoba' || g) from generate_series(1, 5) g;
    insert into contacts (owner, id, friend) select '${ANIA}', nick, id from profiles where nick like 'osoba%'`)
  const people = [1, 2, 3, 4, 5].map((n) => `osoba${n}`)
  await assert.rejects(as(ANIA, `select save_group(null, 'Dom', $1)`, [people]), /limit/)
  const [{ g }] = await as<{ g: string }>(ANIA, `select save_group(null, 'Dom', $1) g`, [people.slice(0, 4)])
  await assert.rejects(as(ANIA, `select save_group($1, 'Dom', $2)`, [g, people.slice(4)]), /limit/)
  await as(ANIA, `select save_group($1, 'Nowa nazwa', $2)`, [g, people.slice(0, 1)]) // ta osoba już tu jest
  assert.deepEqual(await as(ANIA, 'select g.name, count(*)::int n from groups g join members m on m.group_id = g.id group by 1'), [{ name: 'Nowa nazwa', n: 5 }])
  await assert.rejects(as(ANIA, `select save_group(null, '  ', '{}')`))
  await as(ANIA, `select save_group(null, 'g' || g, '{}') from generate_series(1, 19) g`)
  await assert.rejects(as(ANIA, `select save_group(null, 'za dużo', '{}')`), /groups/)
})

test('grupa: wyjście, usunięcie osoby, konta i całej grupy', async () => {
  const { db, as, save, data, g, roles } = await crew()
  await save(ANIA, 'ani', null, { ...list(), group: g })
  await save(BARTEK, 'bartka', null, { ...list(), group: g })
  await as(ANIA, 'select leave_group($1, $2)', [g, BARTEK])
  assert.deepEqual([await roles(), await data(BARTEK, 'bartka'), await data(BARTEK, 'ani')], [['ania owner'], undefined, undefined]) // nie widzi już nawet swojego
  assert.deepEqual(await as(ANIA, 'select id, owner from tasks order by id'), [{ id: 'ani', owner: ANIA }, { id: 'bartka', owner: null }])
  await assert.rejects(save(BARTEK, 'bartka', list(), list('chleb')), /forbidden/)
  await as(BARTEK, `select end_task('bartka', true)`)
  assert.ok(await data(ANIA, 'bartka'))
  // Wraca, a gdy Ania usuwa konto, grupa i zadania zostają u Bartka.
  await as(ANIA, `select save_group($1, 'Dom', array(select id from contacts))`, [g])
  await as(BARTEK, 'select join_group($1)', [g])
  await as(ANIA, 'select delete_account()')
  assert.deepEqual([await roles(), (await as<{ id: string }>(BARTEK, 'select id from tasks order by id')).map((t) => t.id)], [['bartek owner'], ['ani', 'bartka']])
  await db.exec('delete from realtime.messages')
  await as(BARTEK, 'delete from groups')
  for (const table of ['groups', 'members', 'tasks']) assert.equal((await db.query(`select from ${table}`)).rows.length, 0)
  assert.deepEqual((await db.query('select distinct topic from realtime.messages')).rows, [{ topic: `user:${BARTEK}` }])
  // Gdy wychodzi ostatnia osoba, grupa znika razem z zaproszeniami.
  await as(BARTEK, `select save_group(null, 'Sam', '{}')`)
  await as(BARTEK, 'select leave_group(id, $1) from groups', [BARTEK])
  assert.equal((await db.query('select from groups')).rows.length, 0)
})
