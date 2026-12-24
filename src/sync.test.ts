import assert from 'node:assert/strict'
import { test } from 'node:test'
import { renamePerson, setRelation, type State, type Task } from './logic.ts'
import { changes, stateFrom, taskFrom, type ContactRow, type TaskRow } from './sync.ts'

const task = (id: string, more: Partial<Task> = {}): Task => ({ id, title: id, text: '', at: null, doer: null, fan: null, ...more })
const contact = (id: string, more: Partial<ContactRow> = {}): ContactRow => ({ id, friend: null, name: '', relation: 'friend', hearts: 0, status: 'accepted', ...more })
const row = (id: string, owner: string, more: Partial<TaskRow> = {}): TaskRow => ({ id, owner, doer: null, data: { title: id }, seen: true, state: 'open', news_by: null, ...more })

test('serwer: cudze zadanie robię ja, a bliska osoba je doceni', () => {
  const profiles = [{ id: 'ja', nick: 'ja', first: '', last: '', emoji: '' }, { id: 'mama', nick: 'mama', first: 'Ewa', last: '', emoji: '' }, { id: 'kolega', nick: 'kol', first: '', last: '', emoji: '' }]
  const contacts = [contact('m', { friend: 'mama', relation: 'family' }), contact('k', { friend: 'kolega' }), contact('b', { name: 'Bez konta' }), contact('z', { friend: 'x', status: 'received' })]
  const { people, tasks, news } = stateFrom('ja', profiles, contacts, [
    row('od-mamy', 'mama', { doer: 'ja', seen: false, data: { title: 'Mleko', doer: 'cudze-id', fan: 'cudze-id' } }), row('od-kolegi', 'kolega', { doer: 'ja' }),
    row('zrobione', 'ja', { state: 'done', news_by: 'mama' }), row('odrzucone', 'ja', { state: 'refused', news_by: 'kolega' }),
    row('z-linku', 'ja', { state: 'done', data: { title: 'z-linku', doer: 'b' } }),
  ])
  assert.deepEqual(people.map((p) => [p.name, p.status]), [['Ewa', undefined], ['@kol', undefined], ['Bez konta', undefined], ['Someone', 'received']])
  assert.deepEqual(tasks.map((t) => [t.id, t.doer, t.fan, t.from]), [['od-mamy', null, 'm', 'm'], ['od-kolegi', null, null, 'k'], ['odrzucone', null, null, undefined]])
  assert.deepEqual(tasks.map((t) => t.fresh), [true, undefined, undefined])
  assert.deepEqual(news.map((n) => [n.kind, n.who, n.title]), [['new', 'Ewa', 'Mleko'], ['done', 'Ewa', 'zrobione'], ['refused', '@kol', 'odrzucone'], ['done', 'Bez konta', 'z-linku']])
})

test('serwer: własna nazwa znajomego wygrywa z tą z konta, a pusta ją przywraca', () => {
  const profiles = [{ id: 'anna', nick: 'anna', first: 'Anna', last: 'Nowak', emoji: '' }]
  const state = (name: string): State => ({ ...stateFrom('ja', profiles, [contact('m', { friend: 'anna', name }), contact('b', { name: 'Babcia' })], []) })
  assert.deepEqual([state('').people[0].name, state('Mama').people[0].name, state('Mama').people[0].real], ['Anna Nowak', 'Mama', 'Anna Nowak'])
  const sent = (from: string, id: string, to: string) => changes(state(from), renamePerson(state(from), id, to))
  assert.deepEqual(sent('', 'm', ' Mama '), [{ do: 'setPerson', id: 'm', row: { name: 'Mama' } }])
  assert.deepEqual(sent('Mama', 'm', ' '), [{ do: 'setPerson', id: 'm', row: { name: '' } }])
  assert.deepEqual([sent('', 'b', 'Babunia'), sent('', 'b', '')], [[{ do: 'setPerson', id: 'b', row: { name: 'Babunia' } }], []])
})

test('serwer: historia z bazy zastępuje tę z przeglądarki, a jej brak nic nie zmienia', () => {
  const { history } = stateFrom('ja', [], [], [], [{ id: 'h', data: { title: 'Mleko', at: [21, 52], from: 'm', fan: 5 }, done_at: '2026-12-23T10:00:00+00:00' }])
  assert.deepEqual(history!.map((p) => [p.id, p.title, p.at, p.from, p.fan, p.doneAt]), [['h', 'Mleko', [21, 52], 'm', null, Date.UTC(2026, 11, 23, 10)]])
  assert.ok(!('history' in stateFrom('ja', [], [], [])))
})

test('serwer: popsute zadanie od kogoś nie psuje strony', () => {
  const bad = taskFrom('x', { title: 5, at: [999, 'a'], items: [null, { id: 1 }, { id: 'a', text: {}, done: 'tak' }], shops: [{ id: 's', name: 'Bez miejsca' }], goal: { target: -1 }, icon: 'toString' })
  assert.deepEqual(bad, { ...task('x', { title: 'Task' }), items: [{ id: 'a', text: '', done: false }], shops: [] })
  const good = task('y', { at: [21, 52], items: [{ id: 'a', text: 'Mleko', done: true, shop: 's' }], shops: [{ id: 's', name: 'Sklep', at: [21, 52] }], goal: { now: 1, target: 5, unit: 'zł' }, big: true, icon: 'cart.fill' })
  const { id, ...data } = good
  assert.deepEqual(taskFrom(id, JSON.parse(JSON.stringify(data))), good)
})

test('serwer: wysyła tylko to, co się zmieniło, w dobrej kolejności', () => {
  const mama = { id: 'm', name: 'Mama', relation: 'family' as const, hearts: 0 }
  const before: State = { people: [mama, { ...mama, id: 'stary' }], tasks: [task('a'), task('b'), task('c')] }
  const after: State = { people: [{ ...mama, hearts: 1 }, { ...mama, id: 'nowy' }], tasks: [task('a'), task('b', { title: 'inny' }), task('d', { from: 'm', fresh: true })] }
  const sent = changes(before, after, 'c')
  assert.deepEqual(sent.map((c) => `${c.do} ${c.id}`), ['setPerson m', 'addPerson nowy', 'saveTask b', 'saveTask d', 'endTask c', 'removePerson stary'])
  assert.deepEqual(sent[0], { do: 'setPerson', id: 'm', row: { hearts: 1 } })
  assert.equal((sent[4] as { done: boolean }).done, true)
  assert.deepEqual(Object.keys((sent[3] as { after: object }).after), ['title', 'text', 'at', 'doer', 'fan'])
  assert.deepEqual(changes(before, before), [])
})

test('serwer: znajomy przestaje doceniać moje zadania, ale zachowuje serduszka', () => {
  const before: State = { people: [{ id: 'm', name: 'Mama', relation: 'family', hearts: 4 }], tasks: [task('moje', { fan: 'm' }), task('od-mamy', { fan: 'm', from: 'm' }), task('inne')] }
  const after = setRelation(before, 'm', 'friend')
  assert.deepEqual([after.people[0].hearts, after.tasks.map((t) => t.fan)], [4, [null, 'm', null]])
  assert.deepEqual(changes(before, after).map((c) => `${c.do} ${c.id}`), ['setPerson m', 'saveTask moje'])
  assert.deepEqual(setRelation(before, 'm', 'partner').tasks, before.tasks)
})

test('serwer: grupa, jej zadania i to, kto je dodał albo zrobił', () => {
  const profile = (id: string, first: string) => ({ id, nick: id, first, last: '', emoji: '' })
  const member = (group_id: string, member: string, role: 'owner' | 'member' | 'invited', invited_by: string | null = null) => ({ group_id, member, role, invited_by })
  const state = stateFrom('ja', [profile('ja', 'Ola'), profile('mama', 'Ewa'), profile('zosia', 'Zosia')], [contact('m', { friend: 'mama', name: 'Mama' })], [
    row('od-zosi', 'zosia', { group_id: 'g', seen_by: ['zosia'] }), row('moje', 'ja', { group_id: 'g', seen_by: ['ja'] }), row('po-kims', 'x', { owner: null, group_id: 'g', seen_by: ['ja'] }), row('nieznana', 'mama', { group_id: 'inna' }),
  ], [{ id: 'h', data: { title: 'Śmieci', group: { id: 'g', name: 'Dom' }, by: 'mama' }, done_at: '2026-12-23T10:00:00Z', news: true }, { id: 'h2', data: { title: 'Pranie', group: { id: 'g', name: 'Dom' }, by: 'ja' }, done_at: '2026-12-23T10:00:00Z', news: false }],
  [{ id: 'g', name: 'Dom' }, { id: 'z', name: 'Praca' }], [member('g', 'obca', 'invited', 'mama'), member('g', 'ja', 'member', 'mama'), member('g', 'zosia', 'member'), member('g', 'mama', 'owner'), member('z', 'ja', 'invited', 'mama')])
  assert.deepEqual(state.groups!.map((g) => [g.name, g.by, g.members.map((m) => m.name)]), [['Dom', undefined, ['Mama', 'You', 'Zosia', 'Invited person']], ['Praca', 'Mama', ['You']]])
  assert.deepEqual(state.tasks.map((t) => [t.id, t.group?.name, t.by, t.fresh]), [['od-zosi', 'Dom', 'Zosia', true], ['moje', 'Dom', undefined, undefined], ['po-kims', 'Dom', undefined, undefined]])
  assert.deepEqual(state.news, [{ id: 'h', kind: 'done', who: 'Mama', title: 'Śmieci' }])
  assert.deepEqual(state.history!.map((p) => [p.group?.name, p.by]), [['Dom', 'Mama'], ['Dom', undefined]])
  assert.ok(!('groups' in stateFrom('ja', [], [], []))) // starsza baza
  const [sent] = changes({ people: [], tasks: [] }, { people: [], tasks: [state.tasks[0]] }) as { after: Record<string, unknown> }[]
  assert.deepEqual([sent.after.group, 'by' in sent.after, 'fresh' in sent.after], ['g', false, false])
})
