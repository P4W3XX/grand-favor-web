'use client'
import type { Map } from 'maplibre-gl'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { addToLink, checkInLink, finishLink, insist, openLink } from './cloud'
import { tr } from './lang'
import { addProgress, allDone, branches, count, editItems, fit, initials, inShop, missing, type Item, type LngLat, type Task } from './logic'
import { MapCanvas, MapMark } from './MapCanvas'
import { mapStyle } from './mapStyle'
import { useDark } from './MapView'
import { ask, done, signedIn, tell } from './store'
import type { LinkedTask } from './sync'
import { Check, Fact, Fan, HEAD, Head, List, Progress, ShopPart } from './TaskParts'
import { Button, cx, Empty, PIN, PinBadge, RouteLink, START, TASK, TASK_BODY, TASK_FOOT } from './ui'

const EVERY = 8000

/** Jedno zadanie otwarte z linku, dla osoby bez konta. */
export function LinkTask() {
  const link = useSearchParams().get('k') ?? ''
  const dark = useDark()
  const card = useRef<HTMLElement>(null)
  const [seen, setSeen] = useState<LinkedTask | null>() // null = link już nie działa, undefined = jeszcze nie wiadomo
  const lines = JSON.stringify(seen ? branches(seen.task) : []) // tekst, bo to samo zadanie przychodzi co chwilę jako nowe
  const style = useMemo(() => mapStyle({ dark, is3d: false, lines: JSON.parse(lines) }), [dark, lines])
  const [failed, setFailed] = useState(false)
  const [finished, setFinished] = useState<string>() // kto zlecił zrobione zadanie
  const sending = useRef(0)
  const queue = useRef<Promise<unknown>>(Promise.resolve()) // odhaczenie i cofnięcie mają dotrzeć w tej kolejności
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

  const send = (job: () => Promise<unknown>) => {
    sending.current++
    round.current++
    queue.current = queue.current.then(() => insist(job)).catch(() => tell(tr('Nie udało się zapisać'), tr('Sprawdź internet i spróbuj jeszcze raz.'))).finally(() => { sending.current--; load() })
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
    if (left) ask({ ...left, cancel: tr('Wróć'), choices: [{ label: tr('Zakończ'), kind: 'main', run: end }] })
    else end()
  }

  const task = seen?.task
  return (
    <div className={cx('fixed inset-0 [--rail:0px]', dark ? 'bg-[#4a4a80]' : 'bg-[#4ea8c6]')}>
      <MapCanvas style={style} options={{ center: [19.4, 52], zoom: 5, dragRotate: false }}>
        {(map) => seen && <Places map={map} seen={seen} card={card} />}
      </MapCanvas>
      <main ref={card} aria-label={task?.title ?? tr('Zadanie')} aria-busy={seen === undefined && !failed} className={cx(START, TASK, 'max-h-[60dvh] md:max-h-[calc(100dvh-24px)]')}>
        {finished ? <Empty icon="done" title={tr('Zrobione!')} text={tr('{0} już o tym wie.', finished)} />
          : seen === null ? <Empty icon="done" title={tr('Nie ma tego zadania')} text={tr('Jest już zrobione albo usunięte. Możesz też mieć niepełny link.')} />
          : task ? <TaskBody seen={seen} check={check} add={add} />
          : failed ? <Empty icon="route" title={tr('Nie udało się otworzyć')} text={tr('Sprawdź internet i spróbuj jeszcze raz.')}><Button title={tr('Spróbuj ponownie')} onClick={load} /></Empty>
          : <p className="px-5 py-10 text-center text-dim">{tr('Otwieram zadanie…')}</p>}
        <div className={cx(TASK_FOOT, 'flex flex-col gap-1 pb-1')}>
          {task && !finished && <div className="flex gap-2">
            {task.items?.some((i) => !i.done) ? <Button main disabled title={tr('Zrobione {0}', count(task.items))} className="grow" /> : <Button main title={tr('Zrobione')} icon="check" className="grow" onClick={finish} />}
            {task.at && <RouteLink title={tr('Wyznacz cel')} icon="route" iconOnly at={task.at} />}
          </div>}
          <OwnApp />
        </div>
      </main>
    </div>
  )
}

function OwnApp() {
  const signed = signedIn.use()
  return <Link href={signed ? '/' : '/login'} className="grid h-11 place-items-center text-[15px] text-dim hover:text-text">{signed ? tr('Otwórz moją mapę') : tr('Chcesz zlecać własne zadania? Załóż konto')}</Link>
}

function TaskBody({ seen: { task, from, emoji, fan }, check, add }: { seen: LinkedTask; check: (item: Item) => void; add: (by: number) => void }) {
  const items = task.items ?? [], shops = task.shops ?? []
  const loose = items.filter((i) => !shops.some((shop) => shop.id === i.shop))
  const rows = (some: Item[]) => some.map((item) => <Check key={item.id} item={item} onChange={() => check(item)} />)
  return <>
    <Head sign={emoji || sign(from)} title={task.title} />
    <div className={TASK_BODY}>
      {fan && <Fan name={fan} />}
      {task.text && <p className="break-words whitespace-pre-line">{task.text}</p>}
      <dl>
        <Fact name={tr('Zleca')}>{from}</Fact>
        {task.big && <Fact name={tr('Priorytet')}>{tr('Duży')}</Fact>}
      </dl>
      {task.goal && <Progress goal={task.goal} add={add} />}
      {shops.map((shop) => { const here = inShop(items, shop.id); return <ShopPart key={shop.id} shop={shop} items={here}>{rows(here)}</ShopPart> })}
      {loose.length > 0 && <List>{shops.length > 0 && <h2 className={cx(HEAD, 'px-3 py-2 text-xl')}>{tr('Gdziekolwiek')}</h2>}{rows(loose)}</List>}
    </div>
  </>
}

const sign = (name: string) => initials(name.replace(/^@/, ''))

/** Pinezki zadania i jego sklepów, na środku tej części mapy, której nie zasłania okienko. */
function Places({ map, seen: { task, from, fan }, card }: { map: Map; seen: LinkedTask; card: RefObject<HTMLElement | null> }) {
  const pins: { key: string; at: LngLat; name: string; shop?: boolean; bought?: boolean }[] = [
    ...(task.at ? [{ key: 'task', at: task.at, name: task.title }] : []),
    ...(task.shops ?? []).map((shop) => ({ key: shop.id, at: shop.at, name: shop.name, shop: true, bought: allDone(inShop(task.items, shop.id)) })),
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
  return pins.map(({ key, at, name, shop, bought }) => {
    const pin = shop && task.at ? PIN.shop : PIN.main
    return (
      <MapMark key={key} map={map} at={at} anchor="top" y={-pin.tip} z={shop ? 0 : 1}>
        <div className="flex w-40 flex-col items-center">
          <span className={cx('grid place-items-center', pin.box)}><PinBadge text={sign(from)} icon={shop ? (bought ? 'check' : 'cart.fill') : task.icon} love={!!fan && !shop} big={task.big} size={pin.size} /></span>
          <span className="map-tag max-w-full truncate px-1 uppercase">{name}</span>
        </div>
      </MapMark>
    )
  })
}
