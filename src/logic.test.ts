/// <reference types="node" />
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { EN } from './en.ts'
import { pickLang } from './lang.ts'
import { mergeEdit, addProgress, allDone, branches, bond, cleanNick, completeTask, dayText, distance, editItems, fit, fullName, inShop, itemsFrom, missing, myInitials, parseAmount, parseItems, profileOf, progress, removePerson, removeShop, restore, saveShop, steps, taskMessage, type State, type Task } from './logic.ts'

const state: State = {
  me: [21.0122, 52.2297],
  people: [{ id: 'mama', name: 'Mama', relation: 'family', hearts: 2 }, { id: 'kuba', name: 'Kuba', relation: 'friend', hearts: 0 }],
  tasks: [
    { id: 't1', title: 'Kwiaty', text: '', at: [21, 52], doer: null, fan: 'mama' },
    { id: 't2', title: 'Wiertarka', text: '', at: [21, 52], doer: 'kuba', fan: null },
  ],
}

test('ukończone zadanie znika i daje serduszko', () => {
  const next = completeTask(state, state.tasks[0])
  assert.deepEqual(next.tasks.map((t) => t.id), ['t2'])
  assert.deepEqual(next.people.map((p) => p.hearts), [3, 0])
})

test('historia pamięta wykonane zadanie od najnowszego, a lista ma w niej miejsce sklepu', () => {
  const shops = [{ id: 's', name: 'Sklep', at: [20, 50] as [number, number] }]
  const first = completeTask(state, state.tasks[0], 1)
  const next = completeTask(first, { ...state.tasks[1], at: null, shops, text: 'sekret' }, 2)
  assert.deepEqual(next.history!.map((p) => [p.id, p.at, p.doneAt]), [['t2', [20, 50], 2], ['t1', [21, 52], 1]])
  assert.ok(!('text' in next.history![0]))
  const now = new Date(2026, 11, 23, 0, 30).getTime()
  assert.deepEqual([now, now - 3600e3, now - 30 * 3600e3, new Date(2025, 4, 1).getTime()].map((t) => dayText(t, now)), ['Today', 'Yesterday', 'December 21', 'May 1, 2025'])
})

test('poziom relacji rośnie od serduszek', () => {
  assert.deepEqual([0, 2, 3, 9, 10, 25, 99].map((n) => bond(n).level), [1, 1, 2, 2, 3, 4, 4])
  assert.deepEqual([bond(2).next!.left, bond(25).next], [1, undefined])
  assert.deepEqual([bond(0).fill, bond(3).fill, bond(25).fill], [[0, 0, 0, 0], [1, 0, 0, 0], [1, 1, 1, 1]])
})

test('usunięcie kontaktu kasuje jego zlecenia, ale nie zadania dla niego', () => {
  assert.deepEqual(removePerson(state, 'kuba').tasks.map((t) => t.id), ['t1'])
  const next = removePerson(state, 'mama')
  assert.deepEqual(next.tasks.map((t) => [t.id, t.fan]), [['t1', null], ['t2', null]])
})

test('lista: przecinki, wklejone linie i ułamki', () => {
  const texts = (text: string) => parseItems(text).map((i) => i.text)
  assert.deepEqual(texts('Mleko, 1,5 kg mąki,'), ['Mleko', '1,5 kg mąki'])
  assert.deepEqual(texts('- Jajka\n\n• Chleb\nPapier 3-warstwowy\n'), ['Jajka', 'Chleb', 'Papier 3-warstwowy'])
  assert.deepEqual(texts(' \n, '), [])
})

test('odhaczanie zmienia tylko to zadanie, także zapisane bez listy', () => {
  const next = editItems(state, 't1', (items) => [...items, ...parseItems('Mleko, Chleb').map((i, n) => ({ ...i, done: n === 0 }))])
  assert.deepEqual(next.tasks.map(progress), ['List 1/2', undefined])
})

test('sklepy: rzecz należy do jednego, a usunięcie sklepu jej nie kasuje', () => {
  const shop = (id: string) => ({ id, name: id, at: [21, 52] as [number, number] })
  const where = (s: State) => s.tasks[0].items!.map((i) => i.shop)
  let next = editItems(state, 't1', () => ['a', 'b', 'c'].map((id) => ({ id, text: id, done: false })))
  next = saveShop(next, 't1', shop('lidl'), ['a', 'b'])
  next = saveShop(next, 't1', shop('piekarnia'), ['b'])
  assert.deepEqual(where(next), ['lidl', 'piekarnia', undefined])
  next = saveShop(next, 't1', { ...shop('lidl'), name: 'Lidl' }, ['c'])
  assert.deepEqual(where(next), [undefined, 'piekarnia', 'lidl'])
  assert.deepEqual(next.tasks[0].shops!.map((s) => s.name), ['Lidl', 'piekarnia'])
  next = removeShop(next, 't1', 'piekarnia')
  assert.deepEqual(where(next), [undefined, undefined, 'lidl'])
  assert.equal(next.tasks[0].shops!.length, 1)
})

test('mapa mieści wszystkie sklepy, a przy jednym punkcie nie zbliża bez końca', () => {
  assert.deepEqual(fit([[21, 52], [21, 52]], 300, 300), { center: [21, 52], zoom: 15 })
  const { center, zoom } = fit([[20, 52], [22, 52]], 512, 512) // 2 stopnie = 1/180 świata
  assert.deepEqual(center, [21, 52])
  assert.ok(Math.abs(zoom - Math.log2(180)) < 1e-9)
})

test('odległość: Warszawa - Kraków, kilka km i metry', () => {
  assert.equal(distance([21.0122, 52.2297], [19.945, 50.0647]), '252 km')
  assert.equal(distance([21, 52], [21, 52.0319]), '3.5 km')
  assert.equal(distance([21, 52], [21, 52.003]), '330 m')
})

test('profil: inicjały i nick', () => {
  const empty = profileOf(state) // stan zapisany, zanim było konto
  assert.equal(myInitials(empty), 'ME')
  assert.equal(myInitials({ ...empty, first: ' Paweł Jan ', last: 'Sarzyński' }), 'PS')
  assert.equal(myInitials({ ...empty, last: 'Sarzyński' }), 'S')
  assert.equal(fullName({ ...empty, first: 'Paweł ', last: '' }), 'Paweł')
  assert.equal(cleanNick('@Pawełek X_1.0'), 'pawelekx_1.0')
})

test('zapis: dawne logowanie to obejrzane powitanie, a uszkodzony nie przechodzi', () => {
  assert.deepEqual(restore({ ...state, login: 'apple' }), { ...state, started: true })
  assert.deepEqual(restore(state), state)
  assert.throws(() => restore({} as State))
})

test('bez lokalizacji nie ma odległości', () => {
  assert.equal(distance(undefined, [21, 52]), undefined)
})

test('wiadomość: to, co zostało, sklepy z linkiem i kto doceni', () => {
  const task = { ...state.tasks[0], doer: 'kuba', text: 'Na jutro.', at: null, shops: [{ id: 'a', name: 'Market', at: [21, 52] as [number, number] }, { id: 'b', name: 'Pusty', at: [21, 52] as [number, number] }],
    items: [{ id: '1', text: 'Mleko', done: false, shop: 'a' }, { id: '2', text: 'Ser', done: true, shop: 'a' }, { id: '3', text: 'Róże', done: false }] }
  assert.equal(taskMessage(state, task), 'Kwiaty\nNa jutro.\n• Róże\n\nMarket: https://www.google.com/maps/search/?api=1&query=52.00000,21.00000\n• Mleko\n\nMama will appreciate it ❤️')
  assert.equal(taskMessage(state, state.tasks[1]), 'Wiertarka\nPlace: https://www.google.com/maps/search/?api=1&query=52.00000,21.00000')
})

test('postęp: dodawanie, odejmowanie, grosze i przekroczony cel', () => {
  const saving: State = { ...state, tasks: [{ ...state.tasks[0], at: null, goal: { now: 0, target: 500, unit: 'zł' } }, state.tasks[1]] }
  const after = (...by: number[]) => by.reduce((s, n) => addProgress(s, 't1', n), saving).tasks[0]
  assert.equal(progress(after(50, 12.5)), '62.5 of 500 zł')
  assert.equal(after(0.1, 0.2).goal!.now, 0.3)
  assert.equal(after(50, -80).goal!.now, 0)
  assert.equal(missing(after(499.9))!.text, 'Still needed: 0.1 zł')
  assert.equal(missing(after(550)), undefined)
  assert.equal(progress(after(550)), '550 of 500 zł')
  assert.deepEqual(addProgress(saving, 't2', 5), saving) // zadanie bez celu się nie zmienia
})

test('kwoty: polski i angielski zapis oraz okrągłe kroki', () => {
  assert.deepEqual(['500', '1 500', '12,50', '12.5', '0', '', '-5', 'dużo', '1.500'].map((text) => parseAmount(text, false)), [500, 1500, 12.5, 12.5, undefined, undefined, undefined, undefined, undefined])
  assert.deepEqual(['1,500', '1,234,567.50', '12.50', '12,50'].map((text) => parseAmount(text, true)), [1500, 1234567.5, 12.5, 12.5])
  assert.equal(parseAmount('1,500', false), undefined) // po polsku to półtora z zerami albo pomyłka
  assert.deepEqual([500, 8, 100, 10000, 1, 0.5].map(steps), [[10, 50], [1], [2, 10], [200, 1000], [1], []])
})

test('edycja listy: poprawka nie gubi odhaczenia ani sklepu', () => {
  const old = [{ id: 'a', text: 'Mleko', done: true, shop: 'lidl' }, { id: 'b', text: 'Chleb', done: false }]
  const next = itemsFrom([{ id: 'a', text: 'Mleko 2%, jajka' }, { id: 'nowy', text: 'Masło' }, { id: 'pusty', text: ' ' }], old)
  assert.deepEqual(next.map(({ text, done, shop }) => [text, done, shop]), [['Mleko 2%', true, 'lidl'], ['jajka', false, undefined], ['Masło', false, undefined]])
  assert.equal(next[0].id, 'a')
})

test('formularz: zmiany innych z czasu edycji nie giną', () => {
  const item = (id: string, more = {}) => ({ id, text: id, done: false, ...more })
  const opened: Task = { id: 't', title: 'Dom', text: '', at: null, doer: null, fan: null, big: true, items: [item('a'), item('b'), item('c'), item('d')], goal: { now: 1, target: 5, unit: '' } }
  // Ktoś w tym czasie odhaczył a, usunął c, dopisał x, przestawił miejsce i dodał postęp.
  const now: Task = { ...opened, at: [21, 52], by: 'Mama', items: [item('a', { done: true }), item('b'), item('d'), item('x')], goal: { now: 3, target: 5, unit: '' } }
  const next: Task = { id: 't', title: 'Nowy', text: '', at: null, doer: null, fan: null, items: [item('a', { text: 'A' }), item('b'), item('c'), item('nowe')], goal: { now: 1, target: 9, unit: 'zł' } }
  const { big: _, ...rest } = mergeEdit(opened, next, now)
  assert.equal(_, undefined)
  assert.deepEqual({ ...rest, big: true }, { ...now, title: 'Nowy', items: [item('a', { done: true, text: 'A' }), item('b'), item('x'), item('nowe')], goal: { now: 3, target: 9, unit: 'zł' } })
  const plain = { ...next, items: undefined, goal: undefined }
  assert.deepEqual([mergeEdit(opened, plain, now).items, mergeEdit(opened, plain, now).goal], [undefined, undefined])
})

test('sklepy: co kupić w którym, kiedy gotowe i linie od głównego miejsca', () => {
  const items = [{ id: 'a', text: 'Karp', done: true, shop: 'lidl' }, { id: 'b', text: 'Sól', done: false }]
  const shops = [{ id: 'lidl', name: 'Lidl', at: [21, 52] as [number, number] }]
  assert.deepEqual([allDone(inShop(items, 'lidl')), allDone(inShop(items, 'apteka')), allDone(items), inShop(undefined, 'lidl')], [true, false, false, []]) // pusty sklep nie jest gotowy
  assert.deepEqual([branches({ at: [20, 50], shops }), branches({ at: null, shops }), branches({ at: [20, 50] })], [[[[20, 50], [21, 52]]], [], []])
})

// Testy działają bez przeglądarki, więc teksty są w nich po angielsku.
test('język: pierwszy znany z przeglądarki, a tłumaczenia mają te same miejsca na wartości', () => {
  assert.deepEqual([['pl-PL', 'en'], ['de-DE', 'pl', 'en'], ['en-GB', 'pl'], ['de'], []].map(pickLang), ['pl', 'pl', 'en', 'en', 'en'])
  const slots = (text: string) => (text.match(/\{\d\}/g) ?? []).sort().join()
  assert.deepEqual(Object.entries(EN).filter(([pl, en]) => slots(pl) !== slots(en)), [])
})
