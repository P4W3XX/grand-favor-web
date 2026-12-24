import { useSyncExternalStore } from 'react'
import { tr } from './lang'
import { bond, completeTask, profileOf, restore, type LngLat, type Profile, type State, type Task } from './logic'

/** Bez konta dane są tylko w tej przeglądarce. Z kontem prawdziwe są na serwerze, a tu leży kopia, żeby strona otwierała się od razu. */
const GUEST = 'grand-favor', ACCOUNT = 'grand-favor-konto'
const key = () => (localStorage.getItem(ACCOUNT) === null ? GUEST : ACCOUNT)

function load(): State {
  if (typeof window === 'undefined') return { people: [], tasks: [] } // na serwerze nie ma czyich danych czytać
  let saved: string | null = null
  try {
    saved = localStorage.getItem(key())
    if (saved) return restore(JSON.parse(saved))
  } catch {
    if (saved) localStorage.setItem(`${key()}-uszkodzone`, saved) // następny zapis nadpisze dane, a stąd da się je jeszcze odzyskać
  }
  return { people: [], tasks: [] }
}

export function store<T>(value: T) {
  const listeners = new Set<() => void>()
  const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } }
  return {
    get: () => value,
    set: (next: T) => { value = next; listeners.forEach((listener) => listener()) },
    use: () => useSyncExternalStore(subscribe, () => value, () => value),
  }
}

const app = store(load())
/** Czy ta przeglądarka jest zalogowana. */
export const signedIn = store(typeof window !== 'undefined' && key() === ACCOUNT)
const reload = () => { app.set({ ...load(), me: app.get().me }); signedIn.set(key() === ACCOUNT) }
export const useApp = app.use
export const getState = app.get
type Send = (before: State, after: State, doneId?: string) => void
/** Wysyłanie zmian na serwer, ustawiane po zalogowaniu. */
let send: Send | undefined
export const setSend = (next: Send | undefined) => { send = next }

/** doneId: zadanie, które znika, bo jest zrobione, a nie usunięte */
export const update = (change: (state: State) => State, doneId?: string) => {
  const before = app.get()
  keep(change(before))
  send?.(before, app.get(), doneId)
}
/** Zapis tylko tutaj, bez wysyłania. */
export const keep = (next: State) => {
  app.set(next)
  try {
    localStorage.setItem(key(), JSON.stringify({ ...app.get(), me: undefined })) // lokalizacji nie zapisujemy
  } catch {
    if (key() === GUEST) tell(tr('Nie udało się zapisać'), tr('Przeglądarka blokuje zapisywanie danych albo skończyło się miejsce. Po zamknięciu strony ta zmiana zniknie.'))
  }
}
/** Dane bez konta, żeby przenieść je na konto. */
export const guest = (): State => (key() === GUEST ? app.get() : { people: [], tasks: [] })
export const openAccount = () => {
  if (key() === ACCOUNT) return
  localStorage.setItem(ACCOUNT, JSON.stringify({ people: [], tasks: [], started: true }))
  reload()
}
export const closeAccount = () => {
  if (key() === GUEST) return
  localStorage.removeItem(ACCOUNT)
  localStorage.removeItem(`${ACCOUNT}-uszkodzone`)
  reload()
}
export const clearGuest = () => localStorage.removeItem(GUEST)

export type Maps = 'google' | 'apple'
const MAPS = 'grand-favor-mapy'
/** Mapy, w których otwiera się trasa, '' = jeszcze nie wybrane. W przeglądarce, a nie na koncie, bo telefon i komputer mogą mieć inne. */
export const maps = store<Maps | ''>((() => {
  const saved = typeof window === 'undefined' ? null : localStorage.getItem(MAPS)
  return saved === 'google' || saved === 'apple' ? saved : ''
})())
export const saveMaps = (next: Maps | '') => { maps.set(next); localStorage.setItem(MAPS, next) }

const TOUR = 'grand-favor-samouczek'
/** Czy pokazać samouczek. Zapisane, bo po założeniu konta trzeba czasem najpierw potwierdzić e-mail. */
export const tour = store(typeof window !== 'undefined' && localStorage.getItem(TOUR) !== null)
export const setTour = (on: boolean) => { tour.set(on); if (on) localStorage.setItem(TOUR, 'tak'); else localStorage.removeItem(TOUR) }

/** Bez zapisu na dysk, bo lokalizacja zmienia się co chwilę. */
export const setMe = (me: LngLat | undefined) => app.set({ ...app.get(), me })

// Druga karta z apką musi widzieć zmiany z pierwszej, inaczej nadpisałaby je swoimi.
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => { if (event.key === GUEST || event.key === ACCOUNT) reload() })
}

export const saveProfile = (change: Partial<Profile>) => update((state) => ({ ...state, profile: { ...profileOf(state), ...change } }))

/** Ostatnio wykonane zadanie, dla napisu na ekranie. level: nowy poziom relacji */
export const done = store<{ title: string; name?: string; level?: string } | undefined>(undefined)
export const finish = (task: Task) => {
  const fan = () => app.get().people.find((p) => p.id === task.fan)
  const before = bond(fan()?.hearts ?? 0)
  update((state) => completeTask(state, task), task.id)
  const after = fan(), now = bond(after?.hearts ?? 0)
  done.set({ title: task.title, name: after?.name, ...(now.level > before.level && { level: now.name }) })
}

/** Miejsce pod celownikiem. Podstawia je mapa, a czyta formularz zadania. near: mapa jest na tyle blisko, że celownik coś wskazuje */
export const reticle: { at?: () => LngLat; near?: () => boolean } = {}

export type Choice = { label: string; kind?: 'main' | 'danger'; run: (typed: string) => void }
/** Okienko z pytaniem. input: podpis pola na liczbę */
export type Question = { title: string; text?: string; input?: string; choices: Choice[]; cancel: string }
export const question = store<Question | undefined>(undefined)
export const ask = question.set
export const tell = (title: string, text?: string) => ask({ title, text, choices: [], cancel: 'OK' })
