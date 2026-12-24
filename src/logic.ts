import { lang, locale, tr } from './lang.ts'

export type LngLat = [number, number]
export type Relation = 'partner' | 'family' | 'friend'
/** name: moja nazwa tej osoby, a bez niej ta z konta, user: konto tej osoby, real i nick: imię z nazwiskiem i nick z jej konta, emoji: jej postać, status: zaproszenie bez odpowiedzi, wysłane albo dostane */
export type Person = { id: string; name: string; relation: Relation; hearts: number; user?: string; real?: string; nick?: string; emoji?: string; status?: 'sent' | 'received' }
/** shop: id sklepu z `Task.shops`, brak = wszystko jedno gdzie */
export type Item = { id: string; text: string; done: boolean; shop?: string }
export type Shop = { id: string; name: string; at: LngLat }
/** Cel do uzbierania, np. 320 z 500 zł. unit może być puste. */
export type Goal = { now: number; target: number; unit: string }
/** at: null = bez miejsca, doer: null = ja, fan: kto to doceni, items: lista do odhaczania (brak = zadanie bez listy), big: duży priorytet, icon: brak = inicjały, from: kto z kontem mi je zlecił, fresh: dostane i jeszcze nieotwarte, group: wspólne zadanie tej grupy, by: imię osoby, która je do niej dodała, brak = ja albo nie wiadomo */
export type Task = { id: string; title: string; text: string; at: LngLat | null; doer: string | null; fan: string | null; items?: Item[]; shops?: Shop[]; goal?: Goal; big?: true; icon?: Icon; from?: string; fresh?: true; group?: { id: string; name: string }; by?: string }
/** Obrazki na pinezkę zadania: nazwa symbolu iPhone'a i podpis w formularzu. */
export const ICONS = {
  'camera.macro': tr('Kwiaty'), 'cart.fill': tr('Zakupy'), 'shippingbox.fill': tr('Paczka'), 'gift.fill': tr('Prezent'), 'fork.knife': tr('Jedzenie'), 'house.fill': tr('Dom'),
  'wrench.and.screwdriver.fill': tr('Naprawa'), 'car.fill': tr('Auto'), 'pills.fill': tr('Apteka'), 'pawprint.fill': tr('Zwierzak'), 'banknote.fill': tr('Pieniądze'), 'phone.fill': tr('Telefon'),
} as const
export type Icon = keyof typeof ICONS
/** nick bez małpy, emoji: '' = inicjały */
export type Profile = { nick: string; first: string; last: string; emoji: string }
/** user: konto, me: to ja, invited: jeszcze nie przyjęła zaproszenia, owner: zarządza grupą */
export type Member = { user: string; name: string; emoji?: string; role: 'owner' | 'member' | 'invited'; me?: true }
/** by: kto mnie zaprosił, tylko dopóki nie odpowiem */
export type Group = { id: string; name: string; members: Member[]; by?: string }
export const CREW = 5 // tyle osób mieści grupa, pilnuje tego też baza
/** Wykonane zadanie w historii. at: jego miejsce albo pierwszy sklep z listy, by: kto zrobił zadanie grupy, brak = ja */
export type Past = Pick<Task, 'id' | 'title' | 'at' | 'doer' | 'fan' | 'from' | 'big' | 'icon' | 'group' | 'by'> & { doneAt: number }
/** me: brak = nie wiadomo, gdzie jest telefon; profile: brak, dopóki nikt go nie wypełnił; started: brak = ekran powitalny; history: od najnowszych; groups: brak = nie ma konta albo serwer ich nie zna */
export type State = { me?: LngLat; people: Person[]; tasks: Task[]; profile?: Profile; started?: true; history?: Past[]; groups?: Group[] }

/** Zapisany stan. Rzuca błąd, gdy jest uszkodzony, a dawne logowanie traktuje jak obejrzane powitanie. */
export function restore({ login, ...saved }: State & { login?: string }): State {
  if (!Array.isArray(saved.people) || !Array.isArray(saved.tasks)) throw new Error('Uszkodzony zapis')
  return login ? { ...saved, started: true } : saved
}

export const RELATIONS: Record<Relation, string> = { partner: tr('Druga połówka'), family: tr('Rodzina'), friend: tr('Znajomi') }

export const newId = () => `${Date.now()}-${Math.random().toString(36).slice(2)}`
export const initials = (name: string) => name.trim().split(/\s+/).slice(0, 2).map((word) => [...word][0]).join('').toUpperCase()

export const profileOf = (state: State): Profile => ({ nick: '', first: '', last: '', emoji: '', ...state.profile })
export const fullName = ({ first, last }: Profile) => `${first.trim()} ${last.trim()}`.trim()
/** Inicjał imienia i nazwiska, także przy dwóch imionach. Bez danych „JA”. */
export const myInitials = ({ first, last }: Profile) => (initials(first).slice(0, 1) + initials(last).slice(0, 1)) || tr('JA')
/** „@Paweł X” → „pawelx” */
export const cleanNick = (text: string) => text.toLowerCase().replace(/ł/g, 'l').normalize('NFD').replace(/[^a-z0-9._]/g, '').slice(0, 20)

/** Nick nadany przez bazę kontu z Google, do zmiany na własny. */
export const tempNick = (nick: string) => /^gracz[0-9a-f]{10}$/.test(nick)

/** „Mleko, jajka” albo lista wklejona z wiadomości. Przecinek dzieli tylko przed spacją, żeby „1,5 l mleka” zostało całe. */
export const parseItems = (text: string): Item[] => text.split(/\n|[,;](?=\s|$)/)
  .map((line) => line.replace(/^\s*[-–•*]\s+/, '').trim()).filter(Boolean)
  .map((line) => ({ id: newId(), text: line, done: false }))

export const inShop = (items: Item[] | undefined, shop: string) => (items ?? []).filter((i) => i.shop === shop)
export const allDone = (items: Item[]) => items.length > 0 && items.every((i) => i.done)
/** Linie na mapie od głównego miejsca zadania do każdego sklepu z jego listy. */
export const branches = ({ at, shops }: Pick<Task, 'at' | 'shops'>): [LngLat, LngLat][] => (at ? (shops ?? []).map((shop) => [at, shop.at]) : [])
export const count = (items: Item[]) => `${items.filter((i) => i.done).length}/${items.length}`
export const progress = ({ items, goal }: Task) => (goal ? tr('{0} z {1}', amount(goal.now), amount(goal.target, goal.unit)) : items?.length ? tr('Lista {0}', count(items)) : undefined)

export const amount = (value: number, unit = '') => `${value.toLocaleString(locale)} ${unit}`.trim()
/** „1 500” i „12,50”, a po angielsku też „1,500”, na liczbę większą od zera, a wszystko inne na undefined. */
export function parseAmount(text: string, english = lang === 'en') {
  const plain = text.replace(english ? /\s|,(?=\d{3}(?!\d))/g : /\s/g, '')
  return /^\d{1,9}([.,]\d{1,2})?$/.test(plain) ? Number(plain.replace(',', '.')) || undefined : undefined
}
/** Okrągłe kwoty do szybkiego dodawania: 500 daje 10 i 50, a 8 samo 1. */
export function steps(target: number) {
  const round = (value: number) => {
    const power = 10 ** Math.floor(Math.log10(value))
    return [5, 2, 1].find((n) => n * power <= value)! * power
  }
  return [...new Set([target / 50, target / 10].map((value) => round(Math.max(1, value))))].filter((step) => step <= target)
}
/** Ujemne `by` odejmuje, ale nie poniżej zera. Zaokrągla do groszy, bo 0,1 + 0,2 to nie 0,3. */
export const addProgress = (state: State, taskId: string, by: number): State => ({
  ...state,
  tasks: state.tasks.map((t) => (t.id === taskId && t.goal ? { ...t, goal: { ...t.goal, now: Math.max(0, Math.round((t.goal.now + by) * 100) / 100) } } : t)),
})

/** Czego brakuje do końca zadania, albo undefined. */
export function missing({ items, goal }: Task) {
  if (goal && goal.now < goal.target) return { title: tr('Cel jeszcze nieosiągnięty'), text: tr('Brakuje: {0}', amount(Math.round((goal.target - goal.now) * 100) / 100, goal.unit)) }
  const left = items?.filter((i) => !i.done) ?? []
  if (left.length) return { title: tr('Nie wszystko odhaczone'), text: tr('Zostało: {0}', left.map((i) => i.text).join(', ')) }
}

export function editItems(state: State, taskId: string, change: (items: Item[]) => Item[]): State {
  return { ...state, tasks: state.tasks.map((t) => (t.id === taskId ? { ...t, items: change(t.items ?? []) } : t)) }
}

/** Wiersze z formularza na listę. Poprawiona rzecz zostaje odhaczona i w swoim sklepie. */
export const itemsFrom = (lines: { id: string; text: string }[], old: Item[] = []): Item[] => lines.flatMap((line) => {
  const before = old.find((i) => i.id === line.id)
  return parseItems(line.text).map((item, n) => (before && n === 0 ? { ...before, text: item.text } : item))
})

/** To, co zmienia formularz. */
const EDITED = ['title', 'text', 'at', 'doer', 'fan', 'items', 'shops', 'goal', 'big', 'icon', 'group'] as const
/** Nakłada zmiany z formularza na zadanie `now`, bo od otwarcia formularza (`opened`) ktoś mógł coś odhaczyć albo dopisać. */
export function mergeEdit(opened: Task, next: Task, now: Task): Task {
  const has = (items: Item[] | undefined, id: string) => items?.find((i) => i.id === id)
  const merged = { ...now, ...Object.fromEntries(EDITED.filter((k) => JSON.stringify(opened[k]) !== JSON.stringify(next[k])).map((k) => [k, next[k]])) }
  if (opened.items && next.items && now.items) merged.items = [
    ...now.items.flatMap((i) => { const was = has(opened.items, i.id), is = has(next.items, i.id); return was && !is ? [] : was && is && was.text !== is.text ? { ...i, text: is.text } : i }),
    ...next.items.filter((i) => !has(opened.items, i.id)),
  ]
  if (next.goal && now.goal) merged.goal = { ...merged.goal!, now: now.goal.now }
  return merged
}

const mapLink = ([lng, lat]: LngLat) => `https://www.google.com/maps/search/?api=1&query=${lat.toFixed(5)},${lng.toFixed(5)}` // otwiera się na każdym telefonie
/** Zadanie jako zwykła wiadomość, dla kogoś bez tej apki. */
export function taskMessage(state: State, task: Task) {
  const fan = state.people.find((p) => p.id === task.fan)
  const left = task.items?.filter((i) => !i.done) ?? []
  const list = (shop?: string) => left.filter((i) => i.shop === shop).map((i) => `• ${i.text}`)
  return [
    [task.title, task.text, task.goal && missing(task)?.text, ...list(), task.at && tr('Miejsce: {0}', mapLink(task.at))],
    ...(task.shops ?? []).map((shop) => (list(shop.id).length ? [`${shop.name}: ${mapLink(shop.at)}`, ...list(shop.id)] : [])),
    [fan && tr('{0} to doceni ❤️', fan.name)],
  ].map((part) => part.filter(Boolean).join('\n')).filter(Boolean).join('\n\n')
}

/** Dodaje albo zmienia sklep i przypina do niego dokładnie te rzeczy. */
export function saveShop(state: State, taskId: string, shop: Shop, itemIds: string[]): State {
  return {
    ...state,
    tasks: state.tasks.map((t) => (t.id !== taskId ? t : {
      ...t,
      shops: t.shops?.some((s) => s.id === shop.id) ? t.shops.map((s) => (s.id === shop.id ? shop : s)) : [...(t.shops ?? []), shop],
      items: t.items?.map((i) => (itemIds.includes(i.id) ? { ...i, shop: shop.id } : i.shop === shop.id ? { ...i, shop: undefined } : i)),
    })),
  }
}

/** Rzeczy z usuniętego sklepu zostają na liście. */
export function removeShop(state: State, taskId: string, id: string): State {
  return {
    ...state,
    tasks: state.tasks.map((t) => (t.id !== taskId ? t : {
      ...t, shops: t.shops?.filter((s) => s.id !== id), items: t.items?.map((i) => (i.shop === id ? { ...i, shop: undefined } : i)),
    })),
  }
}

/** Środek i zbliżenie mapy, przy których wszystkie punkty mieszczą się w oknie tej wielkości. */
export function fit(points: LngLat[], width: number, height: number): { center: LngLat; zoom: number } {
  const lngs = points.map((p) => p[0]), lats = points.map((p) => p[1])
  const [west, east, south, north] = [Math.min(...lngs), Math.max(...lngs), Math.min(...lats), Math.max(...lats)]
  const lat = (south + north) / 2
  const world = Math.min((width * 360) / (east - west), (height * 360 * Math.cos((lat * Math.PI) / 180)) / (north - south))
  return { center: [(west + east) / 2, lat], zoom: Math.min(15, Math.log2(world / 512)) } // świat ma 512 px przy zbliżeniu 0
}

export const HISTORY = 200 // tyle ostatnich zadań pamięta historia na stronie
export function completeTask(state: State, task: Task, now = Date.now()): State {
  const { id, title, at, doer, fan, from, big, icon, group } = task
  return {
    ...state,
    history: [{ id, title, at: at ?? task.shops?.[0]?.at ?? null, doer, fan, from, big, icon, group, doneAt: now }, ...(state.history ?? [])].slice(0, HISTORY),
    tasks: state.tasks.filter((t) => t.id !== task.id),
    people: state.people.map((p) => (p.id === task.fan ? { ...p, hearts: p.hearts + 1 } : p)),
  }
}

/** Poziomy relacji: od ilu serduszek i jak się nazywa. */
const LEVELS = [[0, tr('Rozgrzewka')], [3, tr('Dobry kontakt')], [10, tr('Blisko')], [25, tr('Pełne zaufanie')]] as const
/** next: kolejny poziom i ile do niego brakuje, a na najwyższym brak. fill: zapełnienie każdego odcinka paska od 0 do 1 */
export function bond(hearts: number) {
  const level = LEVELS.filter(([from]) => hearts >= from).length, next = LEVELS[level]
  return {
    level, name: LEVELS[level - 1][1], next: next && { name: next[1], left: next[0] - hearts },
    fill: LEVELS.map(([from], n) => { const to = LEVELS[n + 1]?.[0] ?? from; return hearts >= to ? 1 : Math.max(0, (hearts - from) / (to - from)) }),
  }
}

/** Nagłówek dnia w historii. */
export function dayText(time: number, now = Date.now()) {
  const day = new Date(time), today = new Date(now), yesterday = new Date(now)
  yesterday.setDate(today.getDate() - 1)
  if (day.toDateString() === today.toDateString()) return tr('Dziś')
  if (day.toDateString() === yesterday.toDateString()) return tr('Wczoraj')
  return day.toLocaleDateString(locale, { day: 'numeric', month: 'long', ...(day.getFullYear() !== today.getFullYear() && { year: 'numeric' }) })
}

/** Jak nazywa się ktoś z kontem, dopóki nie dostanie ode mnie własnej nazwy. */
export const accountName = ({ real, nick }: Pick<Person, 'real' | 'nick'>) => real || (nick && `@${nick}`) || tr('Ktoś')
/** Pusta nazwa przywraca tę z konta, a bez konta nic nie zmienia. */
export const renamePerson = (state: State, id: string, name: string): State => ({
  ...state, people: state.people.map((p) => (p.id === id ? { ...p, name: name.trim() || (p.user ? accountName(p) : p.name) } : p)),
})

/** Serduszka dają tylko bliscy, więc znajomy przestaje doceniać moje zadania. Zebrane serduszka zostają na później. */
export const setRelation = (state: State, id: string, relation: Relation): State => ({
  ...state,
  people: state.people.map((p) => (p.id === id ? { ...p, relation } : p)),
  tasks: relation === 'friend' ? state.tasks.map((t) => (t.fan === id && !t.from ? { ...t, fan: null } : t)) : state.tasks,
})

/** Zadania zlecone tej osobie znikają, a zadania dla niej zostają bez serduszka. */
export function removePerson(state: State, id: string): State {
  return {
    ...state,
    people: state.people.filter((p) => p.id !== id),
    tasks: state.tasks.filter((t) => t.doer !== id).map((t) => (t.fan === id ? { ...t, fan: null } : t)),
  }
}

function km([lng1, lat1]: LngLat, [lng2, lat2]: LngLat) {
  const rad = Math.PI / 180
  const a = Math.sin(((lat2 - lat1) * rad) / 2) ** 2
    + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(((lng2 - lng1) * rad) / 2) ** 2
  return 2 * 6371 * Math.asin(Math.sqrt(a))
}
/** Bez znanej lokalizacji nie ma odległości. */
export function distance(from: LngLat | undefined, to: LngLat) {
  if (!from) return undefined
  const far = km(from, to)
  if (far < 0.995) return `${Math.round(far * 100) * 10} m`
  return `${far < 10 ? far.toLocaleString(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : Math.round(far)} km`
}
