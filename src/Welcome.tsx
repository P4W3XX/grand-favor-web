'use client'
import Link from 'next/link'
import { useMemo } from 'react'
import { cloud } from './cloud'
import { lang, saveLang, tr } from './lang'
import { MapCanvas, MapMark } from './MapCanvas'
import { mapStyle } from './mapStyle'
import { update } from './store'
import { Button, cx, PinBadge, START, STRIP } from './ui'

const PINS = [
  { icon: 'camera.macro', love: true, big: false, title: tr('Kup kwiaty'), at: [-0.0035, 0.0062] },
  { icon: 'wrench.and.screwdriver.fill', love: false, big: false, title: tr('Oddaj wiertarkę'), at: [0.002, 0.0032] },
  { icon: 'fork.knife', love: true, big: true, title: tr('Zarezerwuj stolik'), at: [-0.0036, -0.0002] },
  { icon: 'shippingbox.fill', love: false, big: false, title: tr('Odbierz paczkę'), at: [0.0075, -0.0015] },
  { icon: 'gift.fill', love: true, big: true, title: tr('Kup prezent'), at: [0.0125, 0.0045] },
] as const
const [LNG, LAT] = [21.0122, 52.2297] // samo tło

/** Pierwsze wejście, a z serwerem także każde bez zalogowania. covered: na wierzchu jest logowanie, zostaje sama mapa */
export function Welcome({ covered }: { covered: boolean }) {
  const style = useMemo(() => {
    const whole = mapStyle({ dark: true, is3d: true })
    return { ...whole, layers: whole.layers.filter((layer) => layer.id !== 'district') } // nazwy dzielnic wchodziłyby na pinezki
  }, [])
  const beside = window.innerWidth >= 768 // okienko stoi wtedy z lewej, a nie na dole
  const low = !beside && window.innerHeight - 1.64 * Math.min(168, window.innerWidth * 0.32) < 570 // nad tytułem mieszczą się wtedy tylko dwie pinezki
  return (
    <div className="fixed inset-0 bg-[#4a4a80] [--rail:0px]">
      <div aria-hidden className="absolute inset-0">
        <MapCanvas style={style} options={{ center: beside ? [LNG - 0.0065, LAT + 0.003] : [LNG + 0.002, LAT - (low ? 0.0078 : 0.0065)], zoom: 14.2, pitch: 50, bearing: -18, interactive: false }}>
          {(map) => (beside ? PINS : PINS.slice(0, low ? 2 : 3)).map(({ title, at, ...badge }) => (
            <MapMark key={title} map={map} at={[LNG + at[0], LAT + at[1]]}>
              <div className="flex flex-col items-center gap-1.5 px-2.5 pt-2.5"><PinBadge text="" {...badge} size={44} /><span className="map-tag whitespace-nowrap uppercase">{title}</span></div>
            </MapMark>
          ))}
        </MapCanvas>
      </div>
      {/* zachód słońca z GTA: na telefonie ciemnieje do dołu, na komputerze do lewej, gdzie stoi okienko */}
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgb(69_43_84/.95)_0%,rgb(147_81_127/.35)_12%,rgb(94_60_105/0)_34%,rgb(69_43_84/.85)_56%,#452b54_74%)] md:bg-[linear-gradient(180deg,rgb(147_81_127/.75)_0%,rgb(147_81_127/.25)_22%,rgb(94_60_105/0)_45%),linear-gradient(90deg,#452b54_0%,rgb(94_60_105/.9)_28%,rgb(147_81_127/.3)_56%,rgb(147_81_127/.08)_100%)]" />
      {/* na telefonie po lewej pod podpisem mapy, bo po prawej są pinezki */}
      {!covered && <button type="button" lang={lang === 'pl' ? 'en' : 'pl'} onClick={() => saveLang(lang === 'pl' ? 'en' : 'pl')} className="glass absolute top-[calc(env(safe-area-inset-top)+60px)] left-4 h-11 rounded-full px-5 font-semibold hover:text-pink md:top-6 md:right-6 md:left-auto">{lang === 'pl' ? 'English' : 'Polski'}</button>}
      {!covered && (
        <main className={cx(START, 'flex flex-col gap-5')}>
          <h1 className="font-head text-[clamp(104px,32vw,168px)] leading-[.82] text-white">Grand<br />Favor</h1>
          <div className="mission">
            <p className="px-5 pt-6 pb-5">{tr('Zlecaj zadania bliskim i zaznaczaj na mapie, gdzie mają je zrobić.')}</p>
            <div className={cx(STRIP, 'grid gap-2')}>
              {cloud ? <>
                <Link href="/login" className="grid h-12 place-items-center bg-pink text-[17px] font-semibold text-onpink transition hover:brightness-105 active:scale-[.97]">{tr('Załóż konto')}</Link>
                <Link href="/login?new=no" className="grid h-12 place-items-center bg-card text-[17px] font-semibold transition hover:brightness-125 active:scale-[.97]">{tr('Mam już konto')}</Link>
              </> : <Button main title={tr('Zaczynamy')} onClick={() => update((now) => ({ ...now, started: true }))} />}
            </div>
          </div>
        </main>
      )}
    </div>
  )
}
