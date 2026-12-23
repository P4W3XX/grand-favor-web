'use client'
import type { Map } from 'maplibre-gl'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { addToLink, checkInLink, finishLink, openLink } from './cloud'
import { addProgress, count, editItems, fit, initials, missing, type Item, type LngLat, type Task } from './logic'
import { MapCanvas, MapMark } from './MapCanvas'
import { mapStyle } from './mapStyle'
import { useDark } from './MapView'
import { ask, done, signedIn, tell } from './store'
import type { LinkedTask } from './sync'
import { Check, Fact, Fan, HEAD, Progress } from './TaskParts'
import { Button, cx, Empty, Icon, PinBadge, RouteLink, Sign, START, STRIP } from './ui'

const EVERY = 8000

/** Jedno zadanie otwarte z linku, dla osoby bez konta. */
export function LinkTask() {
  const link = useSearchParams().get('k') ?? ''
  const dark = useDark()
  const style = useMemo(() => mapStyle({ dark, is3d: false }), [dark])
  const card = useRef<HTMLElement>(null)
  const [seen, setSeen] = useState<LinkedTask | null>() // null = link już nie działa, undefined = jeszcze nie wiadomo
  const [failed, setFailed] = useState(false)
  const [finished, setFinished] = useState<string>() // kto zlecił zrobione zadanie
  const sending = useRef(0)
  const round = useRef(0) // starsza odpowiedź nie cofa nowszej zmiany

  const load = useCallback(async () => {
    if (sending.current) return
    const mine = ++round.current
    try {
      const next = await openLink(link)
      if (mine === round.current) { setSeen(next); setFailed(false) }
    } catch { setFailed(true) }
  }, [link])
  // shortcut: bez konta nie ma kanału na żywo, więc pyta co 8 s. Publiczny kanał, gdy linków będzie dużo.
  useEffect(() => {
    if (finished) return
    const run = () => { if (!document.hidden) load() }
    const first = setTimeout(run), timer = setInterval(run, EVERY)
    document.addEventListener('visibilitychange', run)
    return () => { clearTimeout(first); clearInterval(timer); document.removeEventListener('visibilitychange', run) }
  }, [load, finished])

  const send = async (job: () => Promise<unknown>) => {
    sending.current++
    round.current++
    try { await job() } catch { tell('Nie udało się zapisać', 'Sprawdź internet i spróbuj jeszcze raz.') }
    sending.current--
    load()
  }
  const change = (edit: (state: { people: []; tasks: Task[] }) => { tasks: Task[] }) => setSeen((now) => now && { ...now, task: edit({ people: [], tasks: [now.task] }).tasks[0] })
  const check = (item: Item) => {
    change((state) => editItems(state, seen!.task.id, (items) => items.map((i) => (i.id === item.id ? { ...i, done: !item.done } : i))))
    send(() => checkInLink(link, item.id, !item.done))
  }
  const add = (by: number) => { change((state) => addProgress(state, seen!.task.id, by)); send(() => addToLink(link, by)) }
  const finish = () => {
    const end = () => send(async () => {
      if (!await finishLink(link)) return // w tym czasie właściciel je usunął albo zakończył
      setFinished(seen!.from)
      done.set({ title: seen!.task.title })
    })
    const left = missing(seen!.task)
    if (left) ask({ ...left, cancel: 'Wróć', choices: [{ label: 'Zakończ', kind: 'main', run: end }] })
    else end()
  }

  const task = seen?.task
  return (
    <div className={cx('fixed inset-0 [--rail:0px]', dark ? 'bg-[#4a4a80]' : 'bg-[#4ea8c6]')}>
      <MapCanvas style={style} options={{ center: [19.4, 52], zoom: 5, dragRotate: false }}>
        {(map) => seen && <Places map={map} seen={seen} card={card} />}
      </MapCanvas>
      <main ref={card} aria-label={task?.title ?? 'Zadanie'} aria-busy={seen === undefined && !failed} className={cx(START, 'mission flex max-h-[60dvh] flex-col md:max-h-[calc(100dvh-24px)]')}>
        {finished ? <Empty icon="done" title="Zrobione!" text={`${finished} już o tym wie.`} />
          : seen === null ? <Empty icon="done" title="Nie ma tego zadania" text="Jest już zrobione albo usunięte. Możesz też mieć niepełny link." />
          : task ? <TaskBody seen={seen} check={check} add={add} />
          : failed ? <Empty icon="route" title="Nie udało się otworzyć" text="Sprawdź internet i spróbuj jeszcze raz."><Button title="Spróbuj ponownie" onClick={load} /></Empty>
          : <p className="px-5 py-10 text-center text-dim">Otwieram zadanie…</p>}
        <div className={cx(STRIP, 'flex shrink-0 flex-col gap-1 pb-1')}>
          {task && !finished && <div className="flex gap-2">
            {task.items?.some((i) => !i.done) ? <Button main disabled title={`Zrobione ${count(task.items)}`} className="grow" /> : <Button main title="Zrobione" icon="check" className="grow" onClick={finish} />}
            {task.at && <RouteLink title="Wyznacz cel" icon="route" iconOnly at={task.at} />}
          </div>}
          <OwnApp />
        </div>
      </main>
    </div>
  )
}

function OwnApp() {
  const signed = signedIn.use()
  return <Link href={signed ? '/' : '/login'} className="grid h-11 place-items-center text-[15px] text-dim hover:text-text">{signed ? 'Otwórz moją mapę' : 'Chcesz zlecać własne zadania? Załóż konto'}</Link>
}

function TaskBody({ seen: { task, from, emoji, fan }, check, add }: { seen: LinkedTask; check: (item: Item) => void; add: (by: number) => void }) {
  const items = task.items ?? [], shops = task.shops ?? []
  const loose = items.filter((i) => !shops.some((shop) => shop.id === i.shop))
  const rows = (some: Item[]) => some.map((item) => <Check key={item.id} item={item} onChange={() => check(item)} />)
  return (
    <div className="flex min-h-0 flex-col gap-3 overflow-y-auto overscroll-contain p-5 *:shrink-0">
      <header className="flex items-center gap-3">
        <span aria-hidden className={cx(HEAD, 'grid size-13 shrink-0 place-items-center border border-[#f9b3cd] bg-[#c65583] text-[28px] leading-none text-white')}><Sign text={emoji || sign(from)} className="size-full" /></span>
        <h1 className={cx(HEAD, 'min-w-0 grow text-[31px] leading-none break-words text-white')}>{task.title}</h1>
      </header>
      {fan && <Fan name={fan} />}
      {task.text && <p className="break-words whitespace-pre-line">{task.text}</p>}
      <dl>
        <Fact name="Zleca">{from}</Fact>
        {task.big && <Fact name="Priorytet">Duży</Fact>}
      </dl>
      {task.goal && <Progress goal={task.goal} add={add} />}
      {shops.map((shop) => {
        const here = items.filter((i) => i.shop === shop.id)
        return (
          <div key={shop.id}>
            <div className="flex min-h-12 items-center gap-3 border-b border-white/20 pb-2">
              <Icon name="cart.fill" size={24} className="text-pink" />
              <h2 className={cx(HEAD, 'min-w-0 grow truncate text-xl leading-6')}>{shop.name}</h2>
              <RouteLink title={`Wyznacz cel: ${shop.name}`} icon="route" iconOnly at={shop.at} />
            </div>
            {rows(here)}
          </div>
        )
      })}
      {loose.length > 0 && <div>{shops.length > 0 && <h2 className={cx(HEAD, 'text-xl')}>Gdziekolwiek</h2>}{rows(loose)}</div>}
    </div>
  )
}

const sign = (name: string) => initials(name.replace(/^@/, ''))

/** Pinezki zadania i jego sklepów, na środku tej części mapy, której nie zasłania okienko. */
function Places({ map, seen: { task, from, fan }, card }: { map: Map; seen: LinkedTask; card: RefObject<HTMLElement | null> }) {
  const pins: { key: string; at: LngLat; name: string; shop?: true }[] = [
    ...(task.at ? [{ key: 'task', at: task.at, name: task.title }] : []),
    ...(task.shops ?? []).map((shop) => ({ key: shop.id, at: shop.at, name: shop.name, shop: true as const })),
  ]
  const places = JSON.stringify(pins.map((pin) => pin.at))
  useEffect(() => {
    const all: LngLat[] = JSON.parse(places)
    if (!all.length) return
    const show = () => {
      const { top, right } = card.current!.getBoundingClientRect()
      const beside = window.innerWidth >= 768
      const padding = { top: 0, right: 0, left: beside ? right : 0, bottom: beside ? 0 : window.innerHeight - top }
      map.jumpTo({ ...fit(all, Math.max(80, window.innerWidth - padding.left - 160), Math.max(80, window.innerHeight - padding.bottom - 170)), padding })
    }
    show()
    window.addEventListener('resize', show)
    return () => window.removeEventListener('resize', show)
  }, [map, card, places])
  return pins.map(({ key, at, name, shop }) => (
    <MapMark key={key} map={map} at={at} anchor="top" y={-59}>{/* czubek dzióbka jest 59 od góry */}
      <div className="flex w-40 flex-col items-center">
        <span className="grid size-17 place-items-center"><PinBadge text={sign(from)} icon={shop ? 'cart.fill' : task.icon} love={!!fan && !shop} big={task.big} /></span>
        <span className="map-tag max-w-full truncate px-1 uppercase">{name}</span>
      </div>
    </MapMark>
  ))
}
