import { createClient, type RealtimeChannel } from '@supabase/supabase-js'
import { lang, tr } from './lang'
import { CREW, HISTORY, profileOf, type Profile, type Relation, type State } from './logic'
import { clearGuest, closeAccount, getState, guest, keep, openAccount, setSend, setTour, signedIn, store, tell } from './store'
import { changes, linkedFrom, stateFrom, type Change, type ContactRow, type GroupRow, type HistoryRow, type MemberRow, type News, type ProfileRow, type TaskRow } from './sync'

const address = process.env.NEXT_PUBLIC_SUPABASE_URL, publicKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
/** Brak, gdy strona nie ma ustawionego serwera. Wtedy wszystko działa tylko w tej przeglądarce. */
export const cloud = address && publicKey && typeof window !== 'undefined' ? createClient(address, publicKey, { auth: { flowType: 'pkce' } }) : undefined // pkce: po powrocie z Google w adresie nie ma tokenu

/** Kto jest zalogowany. */
export const account = store<{ id: string; email: string } | undefined>(undefined)
export const news = store<News[]>([])

let channel: RealtimeChannel | undefined
let queue: Promise<unknown> = Promise.resolve()
let waiting = 0 // niewysłane zmiany
let round = 0 // numer ostatniego pobrania, starsze odpowiedzi nie nadpisują nowszych
let profileTimer: ReturnType<typeof setTimeout> | undefined

type Result = { error: { message: string; code?: string } | null }
async function ok<T extends Result>(answer: PromiseLike<T>) {
  const result = await answer
  if (result.error) throw result.error
  return result
}

/** Pobiera wszystko od nowa. Czeka, aż własne zmiany dotrą, bo inaczej na chwilę by zniknęły. */
export async function pull() {
  const me = account.get()?.id
  if (!cloud || !me || waiting) return
  const mine = ++round
  try {
    // Starsza baza nie ma historii i grup, a reszta ma działać, więc te zapytania są bez ok() i z gwiazdką zamiast nazw nowych kolumn.
    const [profiles, contacts, tasks, history, groups, members] = await Promise.all([
      ok(cloud.from('profiles').select('id, nick, first, last, emoji')),
      ok(cloud.from('contacts').select('id, friend, name, relation, hearts, status').order('created_at').order('id')),
      ok(cloud.from('tasks').select('*').order('created_at').order('id')),
      cloud.from('history').select('*').order('done_at', { ascending: false }).limit(HISTORY),
      cloud.from('groups').select('id, name').order('created_at').order('id'),
      cloud.from('members').select('group_id, member, role, invited_by').order('joined_at').order('member'),
    ])
    if (mine !== round || waiting || account.get()?.id !== me) return
    const { news: fresh, ...state } = stateFrom(me, profiles.data as ProfileRow[], contacts.data as ContactRow[], tasks.data as TaskRow[], (history.data as HistoryRow[] | null) ?? undefined, (groups.data as GroupRow[] | null) ?? undefined, (members.data as MemberRow[] | null) ?? undefined)
    keep({ ...getState(), ...state })
    news.set(fresh)
  } catch { /* bez internetu zostaje kopia, a po powrocie sieci kanał łączy się i pobiera znowu */ }
}

let stuck = false // nie ma zasięgu i zmiany czekają
const noNet = () => tell(tr('Nie ma połączenia'), tr('Zmiany zapiszą się same, gdy internet wróci. Do tego czasu nie zamykaj strony.'))
/** Bez zasięgu ponawia do skutku, bo rzecz odhaczona w piwnicy sklepu nie może się cofnąć. */
export async function insist<T>(job: () => Promise<T>): Promise<T> {
  for (let again = false; ; again = true) {
    try {
      // Logowanie wygasa po godzinie i bez zasięgu się nie odnowi, a serwer odrzuciłby zmianę bez niego, więc ona też na to czeka.
      if (account.get() && !(await cloud!.auth.getSession()).data.session) throw { code: '' }
      const value = await job()
      stuck = false
      return value
    } catch (error) {
      if ((error as { code?: string }).code !== '') { stuck = false; throw error } // pusty kod = zapytanie nie dotarło do serwera
      if (again && !stuck) { stuck = true; noNet() } // chwilowa przerwa naprawia się sama, bez komunikatu
    }
    await new Promise((next) => setTimeout(next, 2000))
  }
}

/** Kolejka, żeby zmiany docierały po kolei. */
function enqueue(job: () => Promise<unknown>, failed: (error: { message?: string }) => void = (error) => error.message === 'limit'
  ? tell(tr('Za dużo na jednym koncie'), tr('Możesz mieć do 500 zadań i 500 osób. Usuń stare i spróbuj jeszcze raz.'))
  : tell(tr('Nie udało się zapisać na serwerze'), tr('Sprawdź internet i spróbuj jeszcze raz. Ostatnia zmiana mogła się cofnąć.'))) {
  waiting++
  queue = queue.then(() => insist(job)).catch(failed).finally(() => { if (!--waiting) pull() })
  return queue
}

function run(change: Change) {
  const people = cloud!.from('contacts'), owner = account.get()!.id
  switch (change.do) {
    case 'addPerson': return ok(people.upsert({ owner, id: change.id, ...change.row }, { onConflict: 'owner,id', ignoreDuplicates: true }))
    case 'setPerson': return ok(people.update(change.row).eq('owner', owner).eq('id', change.id))
    case 'removePerson': return ok(people.delete().eq('owner', owner).eq('id', change.id))
    case 'saveTask': return ok(cloud!.rpc('save_task', { p_id: change.id, p_before: change.before, p_after: change.after }))
    case 'endTask': return ok(cloud!.rpc('end_task', { p_id: change.id, p_done: change.done }))
  }
}
const runAll = async (all: Change[]) => { for (const change of all) await insist(() => run(change)) }

const UNSENT = 'grand-favor-niewyslane'
/** Zmiany zadań i osób, które nie dotarły jeszcze na serwer. Leżą też w przeglądarce, więc przetrwają zamknięcie strony bez zasięgu. */
// shortcut: strona zamknięta między zapisem na serwerze a odpowiedzią wyśle zmianę drugi raz, a wtedy tylko „+5” w postępie policzy się podwójnie; numer zmiany w bazie, gdy komuś się to zdarzy
let unsent: Change[] = []
function keepUnsent(next: Change[]) {
  unsent = next
  try {
    if (next.length) localStorage.setItem(UNSENT, JSON.stringify(next))
    else localStorage.removeItem(UNSENT)
  } catch { /* przeglądarka nie pozwala zapisywać, więc czekają tylko w pamięci strony */ }
}
const sendAll = (all: Change[]) => enqueue(async () => {
  try { await runAll(all) } finally { keepUnsent(unsent.filter((change) => !all.includes(change))) }
})
function record(before: State, after: State, doneId?: string) {
  const all = changes(before, after, doneId)
  if (all.length) {
    keepUnsent([...unsent, ...all])
    if (account.get()) sendAll(all) // a wcześniej poczekają na enter()
  }
  if (after.profile !== before.profile) sendProfile()
}

/** Profil zmienia się przy każdej literze, więc idzie na serwer dopiero po chwili przerwy. Nick osobno, w saveNick, bo może być zajęty. */
function sendProfile() {
  if (profileTimer) clearTimeout(profileTimer)
  else waiting++ // do wysłania pobieranie nie może cofnąć wpisywanych liter
  profileTimer = setTimeout(() => {
    profileTimer = undefined
    waiting--
    const { first, last, emoji } = profileOf(getState()), me = account.get()
    if (!me) return
    enqueue(() => ok(cloud!.from('profiles').update({ first, last, emoji }).eq('id', me.id)), () => tell(tr('Nie udało się zapisać profilu'), tr('Sprawdź internet i spróbuj jeszcze raz.')))
  }, 900)
}

function enter(id: string, email: string) {
  if (account.get()?.id === id) return
  account.set({ id, email })
  const old = guest()
  openAccount()
  setSend(record)
  if (unsent.length) sendAll(unsent)
  // Zadania sprzed założenia konta przechodzą na konto, a z przeglądarki znikają dopiero po udanym zapisie.
  const moved = changes({ people: [], tasks: [] }, old)
  if (moved.length) enqueue(async () => { await runAll(moved); clearGuest() }, () => tell(tr('Nie udało się przenieść zadań na konto'), tr('Zostały w tej przeglądarce. Wyloguj się, żeby je zobaczyć.')))
  channel = cloud!.channel(`user:${id}`, { config: { private: true } }).on('broadcast', { event: 'change' }, () => { pull() })
  const mine = channel
  // Prywatny kanał wymaga tokenu już przy dołączaniu. SUBSCRIBED przychodzi też po powrocie internetu.
  cloud!.realtime.setAuth().then(() => { if (channel === mine) mine.subscribe((status) => { if (status === 'SUBSCRIBED') pull() }) })
  pull()
}

function leave() {
  account.set(undefined)
  setSend(undefined)
  keepUnsent([])
  if (channel) cloud!.removeChannel(channel)
  channel = undefined
  news.set([])
  closeAccount()
}

/** Pilnuje zalogowania, aż do wywołania zwróconej funkcji. */
export function watchAccount() {
  if (!cloud) return
  const login = `sb-${new URL(address!).hostname.split('.')[0]}-auth-token` // tu Supabase trzyma logowanie
  if (signedIn.get()) { // zanim logowanie się potwierdzi, a bez zasięgu to trwa, zmiany też mają czekać na wysłanie
    unsent = JSON.parse(localStorage.getItem(UNSENT) ?? '[]')
    setSend(record)
  }
  const { data } = cloud.auth.onAuthStateChange((_, session) => {
    // Supabase blokuje własne zapytania, dopóki ta funkcja się nie skończy.
    setTimeout(() => {
      if (session) return enter(session.user.id, session.user.email ?? '')
      if (localStorage.getItem(login)) return // logowanie jest, tylko bez zasięgu nie dało się go odnowić, a Supabase sam próbuje dalej
      leave()
      const back = new URLSearchParams(`${window.location.search.slice(1)}&${window.location.hash.slice(1)}`)
      if (window.location.pathname !== '/' || !(back.has('code') || back.has('error'))) return
      window.history.replaceState(null, '', '/')
      if (back.get('error_code') === 'otp_expired') return tell(tr('Ten link już nie działa'), tr('Jeśli e-mail jest już potwierdzony, po prostu się zaloguj.'))
      if (back.has('code')) return tell(tr('Zaloguj się'), tr('Jeśli właśnie potwierdzasz e-mail, to już się udało. Wpisz teraz swój e-mail i hasło.')) // link z wiadomości otwarty w innej przeglądarce niż ta, w której powstało konto
      tell(tr('Nie udało się zalogować przez Google'), tr('Spróbuj jeszcze raz albo użyj e-maila i hasła.'))
    })
  })
  const back = () => { if (!document.hidden) pull() }
  document.addEventListener('visibilitychange', back)
  return () => { data.subscription.unsubscribe(); document.removeEventListener('visibilitychange', back) }
}

const REASONS: Record<string, string> = {
  invalid_credentials: tr('Zły e-mail albo hasło. Jeśli to konto było już otwierane przez Google, zaloguj się przez Google.'), user_already_exists: tr('Na ten e-mail jest już konto. Zaloguj się.'), email_exists: tr('Na ten e-mail jest już konto. Zaloguj się.'),
  weak_password: tr('To hasło jest za proste. Wymyśl dłuższe.'), email_address_invalid: tr('Ten adres e-mail nie działa.'), over_request_rate_limit: tr('Za dużo prób. Poczekaj chwilę.'), email_not_confirmed: tr('Najpierw kliknij link w wiadomości na e-mailu.'),
  email_address_not_authorized: tr('Na ten adres nie możemy teraz wysłać potwierdzenia. Użyj przycisku „Kontynuuj z Google”.'), over_email_send_rate_limit: tr('Nie możemy teraz wysłać więcej wiadomości. Spróbuj za godzinę albo użyj przycisku „Kontynuuj z Google”.'),
}
const reason = (error: { code?: string }) => REASONS[error.code ?? ''] ?? tr('Coś poszło nie tak. Sprawdź internet i spróbuj jeszcze raz.')

const NICK = /^[a-z0-9._]{3,20}$/
const TAKEN = tr('Ten nick jest zajęty. Wybierz inny.')

/** Zwraca, co poszło nie tak, albo nic. */
export async function signIn(email: string, password: string) {
  const { error } = await cloud!.auth.signInWithPassword({ email, password })
  return error ? reason(error) : undefined
}
export async function signUp(email: string, password: string, profile: Profile) {
  const { nick } = profile
  if (!NICK.test(nick)) return tr('Nick musi mieć od 3 do 20 liter lub cyfr.')
  const free = await cloud!.rpc('nick_free', { p_nick: nick })
  if (free.error) return reason({})
  if (!free.data) return TAKEN
  const { data, error } = await cloud!.auth.signUp({ email, password, options: { data: profile, emailRedirectTo: `${window.location.origin}/` } })
  if (error) return reason(error)
  if (data.user?.identities?.length === 0) return REASONS.email_exists // przy potwierdzaniu e-maila Supabase nie zgłasza tego jako błąd
  setTour(true)
  return data.session ? undefined : tr('Konto czeka na potwierdzenie. Kliknij link w wiadomości na e-mailu, a potem się zaloguj.')
}
/** Przechodzi na stronę Google. Zwraca, co poszło nie tak, albo nic. */
export async function googleSignIn() {
  try {
    const settings = await (await fetch(`${address}/auth/v1/settings`, { headers: { apikey: publicKey! } })).json()
    if (!settings.external?.google) return tr('Logowanie przez Google nie jest jeszcze włączone. Użyj e-maila i hasła.') // inaczej Supabase pokazałby surowy błąd
    const { error } = await cloud!.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: `${window.location.origin}/`, queryParams: { prompt: 'select_account' } } })
    return error ? reason(error) : undefined
  } catch {
    return reason({})
  }
}
/** Zmienia nick dopiero, gdy baza potwierdzi, że nikt go nie ma. Zwraca, co poszło nie tak, albo nic. */
export async function saveNick(change: Pick<Profile, 'nick'> & Partial<Profile>) {
  const { error } = await cloud!.from('profiles').update(change).eq('id', account.get()!.id)
  if (error) return error.code === '23505' ? TAKEN : reason({})
  keep({ ...getState(), profile: { ...profileOf(getState()), ...change } })
  pull() // starsze pobranie w drodze przywróciłoby poprzedni nick
}
/** Czeka, aż wszystkie zmiany dotrą na serwer. */
export const settled = async () => {
  if (stuck) noNet()
  while (waiting) await new Promise((next) => setTimeout(next, 50))
}
export const signOut = async () => { await settled(); await cloud!.auth.signOut({ scope: 'local' }) }
export async function deleteAccount() {
  const { error } = await cloud!.rpc('delete_account')
  if (error) return tell(tr('Nie udało się usunąć konta'), reason({}))
  await cloud!.auth.signOut({ scope: 'local' })
}

/** Adres, pod którym ktoś bez konta zobaczy i zrobi to jedno zadanie. Rzuca błąd, gdy się nie udało. */
export async function shareLink(id: string) {
  if (stuck) throw new Error('Brak internetu')
  await queue // świeżo dodane zadanie musi najpierw dotrzeć na serwer
  const { data } = await ok(cloud!.rpc('share_task', { p_id: id }))
  if (!data) throw new Error('Brak linku')
  return `${window.location.origin}/link?k=${data}${lang === 'pl' ? '&l=pl' : ''}` // l: język podpisu pod linkiem w wiadomości
}
const LINK = /^[0-9a-f-]{36}$/
/** null = link nie działa */
export async function openLink(link: string) {
  if (!cloud || !LINK.test(link)) return null
  const { data } = await ok(cloud.rpc('link_task', { p_link: link }))
  return data ? linkedFrom(data) : null
}
export const checkInLink = (link: string, item: string, done: boolean) => ok(cloud!.rpc('link_check', { p_link: link, p_item: item, p_done: done }))
export const addToLink = (link: string, by: number) => ok(cloud!.rpc('link_add', { p_link: link, p_by: by }))
export const finishLink = async (link: string): Promise<boolean> => (await ok(cloud!.rpc('link_done', { p_link: link }))).data

/** Zaprasza po nicku. Zwraca, co poszło nie tak, albo nic. */
export async function invite(nick: string, relation: Relation) {
  const { error } = await cloud!.rpc('invite', { p_nick: nick, p_relation: relation })
  if (!error) return void pull()
  return { nobody: tr('Nikt nie ma takiego nicku.'), self: tr('To Twój własny nick.'), already: tr('Ta osoba jest już u Ciebie na liście.'), limit: tr('Za dużo zaproszeń czeka na zgodę. Cofnij któreś i spróbuj jeszcze raz.') }[error.message] ?? reason({})
}
export const accept = (id: string, relation: Relation) => {
  keep({ ...getState(), people: getState().people.map((p) => (p.id === id ? { ...p, relation, status: undefined } : p)) })
  enqueue(() => ok(cloud!.rpc('accept', { p_id: id, p_relation: relation })))
}
/** Tworzy grupę albo zmienia nazwę i zaprasza kolejne osoby (id z kontaktów). Zwraca, co poszło nie tak, albo nic. */
export async function saveGroup(id: string | null, name: string, people: string[]) {
  const { error } = await cloud!.rpc('save_group', { p_id: id, p_name: name, p_people: people })
  if (!error) return void await pull()
  return { limit: tr('W grupie może być najwyżej {0} osób.', CREW), groups: tr('Możesz zarządzać najwyżej 20 grupami.'), forbidden: tr('Grupę zmienia tylko osoba, która nią zarządza.') }[error.message] ?? reason({})
}
export const joinGroup = (id: string) => {
  keep({ ...getState(), groups: getState().groups?.map((g) => (g.id === id ? { ...g, by: undefined } : g)) })
  enqueue(() => ok(cloud!.rpc('join_group', { p_id: id })))
}
/** Grupa znika z tej strony od razu, razem ze swoimi zadaniami. */
const forget = (id: string) => keep({ ...getState(), groups: getState().groups?.filter((g) => g.id !== id), tasks: getState().tasks.filter((t) => t.group?.id !== id) })
/** Wychodzi z grupy albo odrzuca zaproszenie, a z `user` usuwa z niej tę osobę. */
export const leaveGroup = (id: string, user?: string) => {
  if (user) keep({ ...getState(), groups: getState().groups?.map((g) => (g.id === id ? { ...g, members: g.members.filter((m) => m.user !== user) } : g)) })
  else forget(id)
  enqueue(() => ok(cloud!.rpc('leave_group', { p_id: id, p_member: user ?? account.get()!.id })))
}
export const deleteGroup = (id: string) => {
  forget(id)
  enqueue(() => ok(cloud!.from('groups').delete().eq('id', id)))
}
export const clearHistory = () => {
  keep({ ...getState(), history: [] })
  const me = account.get()
  if (me) enqueue(() => ok(cloud!.from('history').delete().eq('owner', me.id)))
}
/** Otwarte zadanie nie jest już nowe. */
export const openTask = (id: string) => {
  keep({ ...getState(), tasks: getState().tasks.map((t) => (t.id === id ? { ...t, fresh: undefined } : t)) })
  enqueue(() => ok(cloud!.rpc('read_news', { p_ids: [id] })))
}
export const readNews = (ids: string[]) => {
  news.set([])
  enqueue(() => ok(cloud!.rpc('read_news', { p_ids: ids })))
}
