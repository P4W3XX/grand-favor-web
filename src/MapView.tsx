'use client'
import type { Map, PointLike } from 'maplibre-gl'
import { usePathname, useSearchParams } from 'next/navigation'
import { Fragment, useEffect, useEffectEvent, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { distance, fit, type LngLat, type Task } from './logic'
import { MapCanvas, MapMark } from './MapCanvas'
import { mapStyle, NAMES_FROM, type NearName } from './mapStyle'
import { parseAt, pastUrl, setParams, taskUrl, url, useNav } from './nav'
import { ask, reticle, setMe, tell, useApp } from './store'
import { cx, Icon, PinBadge, taskBadge } from './ui'

const NIGHT = '(prefers-color-scheme: dark)'
export const useDark = () => useSyncExternalStore((change) => { const query = matchMedia(NIGHT); query.addEventListener('change', change); return () => query.removeEventListener('change', change) }, () => matchMedia(NIGHT).matches)
const nameOf = (names: Record<string, unknown>) => String(names['name:pl'] ?? names['name:latin'] ?? names.name)
const GPS = { enableHighAccuracy: true, timeout: 20000, maximumAge: 5000 }
/** Pyta o lokalizację. Zapamiętanej odmowy (blocked) strona nie może cofnąć, trzeba to zrobić w przeglądarce. */
const whereAmI = () => new Promise<LngLat>((found, fail) => {
  const start = Date.now()
  navigator.geolocation.getCurrentPosition((position) => found(lngLat(position)), async (error) => {
    if (error.code !== error.PERMISSION_DENIED) return fail('failed')
    if (Date.now() - start < 500) return fail('blocked') // odmowa od razu, czyli przeglądarka nawet nie zapytała
    const permission = await navigator.permissions?.query({ name: 'geolocation' }).catch(() => undefined)
    fail(permission?.state === 'denied' ? 'blocked' : 'denied')
  }, GPS)
})
const lngLat = ({ coords }: GeolocationPosition): LngLat => [coords.longitude, coords.latitude]

export function MapView() {
  const dark = useDark()
  const state = useApp()
  const [is3d, setIs3d] = useState(false)
  const [near, setNear] = useState<NearName[]>([])
  const style = useMemo(() => mapStyle({ dark, is3d, near }), [dark, is3d, near])
  const [start] = useState(() => { const center = state.tasks.find((t) => t.at)?.at; return center ? { center, zoom: 12.6 } : { center: [19.4, 52] as LngLat, zoom: 5 } }) // Polska, zanim wiadomo, gdzie ktoś jest
  return (
    <div className={cx('fixed inset-0', dark ? 'bg-[#4a4a80]' : 'bg-[#4ea8c6]')}>
      <MapCanvas style={style} options={{ ...start, dragRotate: true }}>
        {(map) => <Scene map={map} is3d={is3d} setIs3d={setIs3d} setNear={setNear} />}
      </MapCanvas>
    </div>
  )
}

function Scene({ map, is3d, setIs3d, setNear }: { map: Map; is3d: boolean; setIs3d: (on: boolean) => void; setNear: (change: (now: NearName[]) => NearName[]) => void }) {
  const state = useApp()
  const nav = useNav()
  const path = usePathname()
  const params = useSearchParams()
  const id = params.get('id'), shopId = params.get('shop')
  const aiming = path === '/add' || path === '/shop' // na środku celownik, a nie wybrane zadanie
  const task = path === '/task' || aiming ? state.tasks.find((t) => t.id === id) : undefined
  const history = path === '/history' ? state.history ?? [] : []
  const selected = aiming ? undefined : task ?? history.find((t) => t.id === id)
  const card = path === '/task' || (path === '/history' && !!selected)
  const placeless = params.get('place') === 'no'
  const [locating, setLocating] = useState(false)
  const [asked, setAsked] = useState(0)
  const clear = useRef<HTMLDivElement>(null)
  const settled = useRef(false) // mapa skacze do użytkownika tylko raz, potem nie wyrywa mu się z ręki

  // Panel zasłania część ekranu, więc środkiem mapy jest środek tego, co widać obok niego.
  const padding = () => {
    const { top, right, bottom, left } = clear.current!.getBoundingClientRect()
    return { top, left, right: window.innerWidth - right, bottom: window.innerHeight - bottom }
  }
  const move = (center: LngLat | null, { min = 0, zoom, tilt = is3d }: { min?: number; zoom?: number; tilt?: boolean } = {}) => map.easeTo({
    center: center ?? map.getCenter(), zoom: zoom ?? Math.max(map.getZoom(), min), pitch: tilt ? 58 : 0, bearing: tilt ? -18 : 0, padding: padding(),
  })

  const show = useEffectEvent(() => {
    const shops = task?.shops ?? []
    const places = selected ? [...(selected.at ? [selected.at] : []), ...shops.map((s) => s.at)] : window.innerWidth >= 768 ? history.flatMap((t) => (t.at ? [t.at] : [])) : [] // na telefonie lista zasłania całą mapę
    if (places.length === 1) return move(places[0], { min: 14 })
    if (places.length) {
      const box = clear.current!.getBoundingClientRect()
      const all = fit(places, Math.max(80, box.width - 200), Math.max(80, box.height - 130)) // zapas na podpisy i przyciski po prawej
      return move(all.center, { zoom: all.zoom })
    }
    move((aiming && (path === '/shop' ? shops.find((s) => s.id === shopId)?.at : task?.at ?? parseAt(params.get('at')))) || null)
  })
  useEffect(() => { show() }, [selected?.id, aiming, path])

  // Przy otwartym zadaniu mapa przybliża się wokół pinezki, a nie kursora, inaczej pinezka wjeżdża pod okienko.
  const open = !!selected
  useEffect(() => {
    for (const zoom of [map.scrollZoom, map.touchZoomRotate]) { zoom.disable(); zoom.enable(open ? { around: 'center' } : undefined) }
  }, [map, open])

  const resize = useEffectEvent(() => { map.setPadding(padding()) })
  useEffect(() => {
    const run = () => resize()
    window.addEventListener('resize', run)
    return () => window.removeEventListener('resize', run)
  }, [])

  const found = useEffectEvent((me: LngLat) => {
    setMe(me)
    if (!settled.current && !selected && !aiming) move(me, { min: 13 })
    settled.current = true
  })
  useEffect(() => {
    if (!navigator.geolocation) return
    const watch = navigator.geolocation.watchPosition((position) => found(lngLat(position)), (error) => { if (error.code === error.PERMISSION_DENIED) setMe(undefined) }, GPS) // o innym błędzie mówi przycisk lokalizacji
    return () => navigator.geolocation.clearWatch(watch)
  }, [asked])

  const locate = () => {
    if (!navigator.geolocation) return tell('Ta przeglądarka nie podaje lokalizacji')
    setLocating(true)
    whereAmI().then((me) => {
      setAsked((n) => n + 1)
      settled.current = true
      setMe(me); move(me, { min: 13 })
    }, (why: 'blocked' | 'denied' | 'failed') => {
      if (why === 'failed') return tell('Nie udało się ustalić lokalizacji', 'Spróbuj jeszcze raz za chwilę.')
      ask({
        ...(why === 'blocked' ? { title: 'Lokalizacja jest zablokowana', text: 'Przeglądarka zapamiętała odmowę. Kliknij ikonkę obok adresu strony, zezwól na lokalizację i dopiero wtedy kliknij OK.' }
          : { title: 'Brak dostępu do lokalizacji', text: 'Bez niej nie widać, jak daleko masz do zadań. Kliknij OK, a przeglądarka zapyta jeszcze raz.' }),
        cancel: 'Anuluj', choices: [{ label: 'OK', kind: 'main', run: locate }],
      })
    }).finally(() => setLocating(false))
  }

  useEffect(() => {
    reticle.at = () => { const { lng, lat } = map.getCenter().wrap(); return [lng, lat] }
    return () => { reticle.at = undefined }
  }, [map])

  const icons = (box: [PointLike, PointLike]) => (map.getLayer('poi') ? map.queryRenderedFeatures(box, { layers: ['poi', 'near-name'] }) : [])
    .flatMap(({ geometry, properties, layer }) => (geometry.type === 'Point' ? [{ at: geometry.coordinates as LngLat, name: nameOf(properties), layer: layer.id }] : []))

  // Dotknięta ikonka albo nazwa. Najpierw dokładnie pod palcem, a dopiero potem obok, żeby nie złapać sąsiada.
  const placeAt = (x: number, y: number) => [1, 12].map((r) => icons([[x - r, y - r], [x + r, y + r]])[0]).find(Boolean)

  // Z bardzo bliska podpisujemy ikonki koło środka.
  const nameCenter = useEffectEvent(() => {
    if (map.getZoom() < NAMES_FROM) return
    const center = map.getCenter(), { x, y } = map.project(center)
    const next = icons([[x - 130, y - 150], [x + 130, y + 150]]).filter((icon) => icon.layer === 'poi').map(({ at, name }): NearName => ({
      at, name, label: name.length > 28 ? `${name.slice(0, 26)}…` : name, // mapa nie łamie wierszy przy własnym foncie
      far: Math.hypot((at[0] - center.lng) * Math.cos((center.lat * Math.PI) / 180), at[1] - center.lat), // bliżej środka = pierwszeństwo, gdy jest ciasno
    }))
    setNear((now) => (JSON.stringify(now) === JSON.stringify(next) ? now : next)) // bez zmian nie rysujemy, bo rysowanie znów by tu wróciło
  })

  const press = useEffectEvent((x: number, y: number, at: LngLat) => {
    const hit = placeless && aiming ? undefined : placeAt(x, y)
    if (aiming) {
      move(hit?.at ?? at)
      if (hit && path === '/add') setParams({ name: hit.name })
    } else if (hit) {
      const form = url('/add', { at: hit.at.join(), name: hit.name })
      if (selected) nav.replace(form)
      else nav.push(form)
    } else if (selected) nav.back()
  })

  useEffect(() => {
    const listeners = [
      map.on('idle', () => nameCenter()),
      map.on('dragstart', () => { settled.current = true }),
      map.on('click', ({ point, lngLat }) => press(point.x, point.y, [lngLat.lng, lngLat.lat])),
      map.on('mouseenter', 'poi', () => { map.getCanvas().style.cursor = 'pointer' }),
      map.on('mouseleave', 'poi', () => { map.getCanvas().style.cursor = '' }),
    ]
    return () => listeners.forEach((listener) => listener.unsubscribe())
  }, [map])

  const pressPin = (task: Task, shop?: LngLat) => {
    if (selected?.id === task.id || aiming) { if (shop) move(shop, { min: 16 }) }
    else if (selected) nav.replace(taskUrl(task.id))
    else nav.push(taskUrl(task.id))
  }
  const toggle3d = () => { setIs3d(!is3d); move(selected?.at ?? null, { min: is3d ? 0 : 15, tilt: !is3d }) }

  const sheet = aiming || card
  return (
    <>
      {state.me && <MapMark map={map} at={state.me}><span role="img" aria-label="Ty" className="grid size-8 place-items-center rounded-full border-2 border-[#3b3e49] bg-[#15161d] text-[13px] text-white shadow-[0_0_0_1.5px_#0e0d13]">▲</span></MapMark>}
      {history.map(({ id, title, at }) => at && (
        <MapMark key={id} map={map} at={at} z={id === selected?.id ? 2 : 1}>
          <button type="button" aria-label={`Wykonane: ${title}`} title={title} onClick={(event) => { event.stopPropagation(); if (selected) nav.replace(pastUrl(id)); else nav.push(pastUrl(id)) }} className="relative grid size-17 place-items-center">
            {id === selected?.id && <Ring />}
            <span className="pointer-events-auto grid size-8 place-items-center rounded-full border-2 border-[#1b1a24] bg-[#f584ae] text-[#1b1a24]"><Icon name="check" size={18} /></span>
          </button>
        </MapMark>
      ))}
      {path !== '/history' && state.tasks.map((task) => (
        <Fragment key={task.id}>
          {task.at && !(path === '/add' && task.id === id) && <Pin map={map} at={task.at} task={task} label={task.title} tag={distance(state.me, task.at) ?? task.title.toUpperCase()} selected={task.id === selected?.id} onPress={() => pressPin(task)} />}
          {task.shops?.map((shop) => !(path === '/shop' && shop.id === shopId) && (
            <Pin key={shop.id} map={map} at={shop.at} task={task} shop label={`${shop.name}, ${task.title}`} tag={shop.name.toUpperCase()} selected={task.id === selected?.id} onPress={() => pressPin(task, shop.at)} />
          ))}
        </Fragment>
      ))}

      <div ref={clear} className={cx('pointer-events-none absolute inset-0 left-(--rail) z-10 grid place-items-center', sheet && 'top-[calc(env(safe-area-inset-top)+48px)] bottom-[56dvh] md:top-0 md:bottom-0', card ? 'md:right-124 md:bottom-[20dvh] xl:left-[calc(var(--rail)+25rem)]' : path !== '/' && 'md:left-[calc(var(--rail)+25rem)]')}>
        {aiming && !placeless && <span className="relative grid size-17 place-items-center"><Ring /><span className="size-2 rounded-full border border-dark bg-pink" /></span>}
      </div>

      <div className="glass absolute z-10 top-[calc(env(safe-area-inset-top)+12px)] right-4 flex flex-col rounded-full md:top-6 md:right-6">
        <button type="button" onClick={locate} disabled={locating} aria-label="Pokaż moją lokalizację" title="Pokaż moją lokalizację" className="grid size-13 place-items-center rounded-full hover:text-pink"><Icon name="location" size={22} className="rotate-90" /></button>
        <button type="button" onClick={toggle3d} aria-label={is3d ? 'Widok płaski' : 'Widok 3D'} title={is3d ? 'Widok płaski' : 'Widok 3D'} className="grid size-13 place-items-center rounded-full pt-0.5 font-head text-2xl hover:text-pink">{is3d ? '2D' : '3D'}</button>
      </div>
    </>
  )
}

/** Przerywany pierścień celownika z GTA. */
const Ring = () => (
  <svg aria-hidden viewBox="0 0 68 68" className="absolute inset-0 size-full" fill="none">
    {[0, 90, 180, 270].map((turn) => <g key={turn} transform={`rotate(${turn} 34 34)`}><path d="M19.6 6.4A31 31 0 0 1 48.4 6.4" stroke="#26272f" strokeWidth="6.5" /><path d="M21.2 7.5A30 30 0 0 1 46.8 7.5" stroke="#fff" strokeWidth="4" /></g>)}
  </svg>
)

/** Duża ikonka mówi, czyje to zadanie, a mały koszyk, że to sklep z jego listy. */
function Pin({ map, at, task, shop, label, tag, selected, onPress }: { map: Map; at: LngLat; task: Task; shop?: boolean; label: string; tag: string; selected: boolean; onPress: () => void }) {
  const state = useApp()
  return (
    <MapMark map={map} at={at} anchor="top" y={-59} z={selected ? 2 : 1}>{/* czubek dzióbka jest 59 od góry i to on stoi na miejscu */}
      <button type="button" aria-label={[label, task.fresh && 'nowe', task.big && 'duży priorytet', distance(state.me, at)].filter(Boolean).join(', ')}
        onClick={(event) => { event.stopPropagation(); onPress() }} className="group flex w-27 flex-col items-center">{/* inaczej mapa dostaje to samo kliknięcie i zamyka panel */}
        <span className="relative grid size-17 place-items-center">
          {selected && <Ring />}
          <span className="pointer-events-auto grid size-12 place-items-center"><PinBadge {...taskBadge(task, state, false)} /></span>
          {shop && <span className="absolute -right-1 bottom-[5px] grid size-7.5 place-items-center rounded-full border-2 border-white bg-dark text-pink"><Icon name="cart.fill" size={16} /></span>}
        </span>
        {/* podpis ma tylko wybrana albo wskazana pinezka, inaczej nachodzą na siebie */}
        <span className={cx('map-tag max-w-full truncate px-1', selected ? 'pointer-events-auto' : 'opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100')}>{tag}</span>
      </button>
    </MapMark>
  )
}
