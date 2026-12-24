'use client'
import { useEffect, useEffectEvent, useRef, useState, type ComponentProps, type MouseEvent, type ReactNode } from 'react'
import { ICON_PATHS, type IconName } from './icons'
import { tr } from './lang'
import { initials, missing, myInitials, profileOf, RELATIONS, type Goal, type Person, type Relation, type State, type Task } from './logic'
import { useNav } from './nav'
import { ask, finish, maps, saveMaps, update, type Maps } from './store'

export const cx = (...names: (string | false | null | undefined)[]) => names.filter(Boolean).join(' ')

export const Icon = ({ name, size = 20, className }: { name: IconName; size?: number; className?: string }) => (
  <svg aria-hidden viewBox="0 0 256 256" width={size} height={size} fill="currentColor" className={cx('shrink-0', className)}><path d={ICON_PATHS[name]} /></svg>
)

/** Znak osoby: postać (adres obrazka z public/faces) albo inicjały. */
export const Sign = ({ text, className }: { text: string; className?: string }) => (
  // eslint-disable-next-line @next/next/no-img-element -- gotowe małe pliki, nie ma czego zmniejszać
  text.startsWith('/') ? <img src={text} alt="" draggable={false} className={cx('block object-cover', className)} /> : text
)

type BadgeLook = { text: string; icon?: IconName; love?: boolean; big?: boolean; fresh?: boolean; group?: boolean; size?: number }
/** Kafelek zadania: ciemny z różowym znakiem, a przy dużym priorytecie różowy z ciemnym. Znak to obrazek, postać albo inicjały. */
export function Badge({ text, icon, love, big, fresh, group, size = 40 }: BadgeLook) {
  const back = big ? 'bg-pink' : 'bg-dark'
  return (
    <span aria-hidden className="relative block shrink-0" style={{ width: size, height: size }}>
      <span className={cx('relative grid size-full place-items-center overflow-hidden font-head leading-none', back, big ? 'text-dark' : 'text-pink', big ? 'border-2 border-pink' : 'border border-line')} style={{ borderRadius: size * 0.26, fontSize: size * 0.56 }}>
        {icon ? <Icon name={icon} size={size * 0.68} /> : text.startsWith('/') ? <Sign text={text} className="size-full" /> : <span className="pt-0.5">{text}</span>}
      </span>
      {love && <Love />}
      {fresh && <Fresh />}
      {group && <Crew />}
    </span>
  )
}
/** Znaczek w rogu: zadanie jest wspólne, całej grupy. */
export const Crew = () => <span className="absolute -right-2 -bottom-2 grid size-5.5 place-items-center rounded-full border-[1.5px] border-white bg-dark text-pink"><Icon name="people" size={14} /></span>
/** Kółko przy nowym zadaniu. Z lewej, bo z prawej bywa serce i koszyk. */
const Fresh = () => <span className="absolute -top-1.5 -left-1.5 size-4 rounded-full border-2 border-[#1b1a24] bg-[#ffd23f]" />
const Love = () => <Icon name="heart" size={24} className="absolute -top-2.5 -right-[11px] fill-[#f0588f] stroke-[#1b1a24] stroke-[30] [paint-order:stroke]" />

/** To samo na mapie, z dzióbkiem i konturem: duży priorytet jest różowy, a zwykły czarny. */
export const PinBadge = ({ text, icon, love, big, fresh, size = 38 }: BadgeLook) => (
  <span aria-hidden className="relative grid shrink-0 place-items-center" style={{ width: size, height: size }}>
    <svg viewBox="0 0 38 44" width={size} height={size * 44 / 38} className="absolute top-0 left-0 overflow-visible" strokeWidth="2.5" strokeLinejoin="round">
      <path d="M9 0H29A9 9 0 0 1 38 9V29A9 9 0 0 1 29 38H25L19 44L13 38H9A9 9 0 0 1 0 29V9A9 9 0 0 1 9 0Z" fill={big ? '#f584ae' : '#232129'} stroke={big ? '#1b1a24' : '#0e0d13'} />
    </svg>
    <span className={cx('relative font-gta leading-none font-semibold', big ? 'text-[#1b1a24]' : 'text-[#f584ae]')} style={{ fontSize: size * 0.6 }}>{icon ? <Icon name={icon} size={size * 0.66} /> : text}</span>
    {love && <Love />}
    {fresh && <Fresh />}
  </span>
)

/** Pinezka na mapie: pole razem z celownikiem, wielkość znaku i ile od góry pola jest czubek dzióbka, bo to on stoi na miejscu. Sklepy z listy są mniejsze od głównego zadania. */
export const PIN = { main: { box: 'size-17', size: 38, tip: 59 }, shop: { box: 'size-14', size: 30, tip: 48 } }

export const myBadge = (state: State) => { const profile = profileOf(state); return profile.emoji || myInitials(profile) }
export const personInitials = ({ name }: Person) => initials(name.replace(/^@/, ''))
/** faces: false = same inicjały zamiast postaci, tak jest na mapie */
export const taskBadge = (task: Pick<Task, 'fan' | 'doer' | 'from' | 'icon' | 'big' | 'fresh' | 'group'>, state: State, faces = true) => {
  const who = state.people.find((p) => p.id === (task.fan ?? task.doer ?? task.from))
  return { text: task.group ? initials(task.group.name) : who ? (faces && who.emoji) || personInitials(who) : faces ? myBadge(state) : myInitials(profileOf(state)), icon: task.icon, love: !!task.fan, big: task.big, fresh: task.fresh, group: !!task.group }
}

/** Kwadrat osoby. */
export const Face = ({ text, size = 40 }: { text: string; size?: number }) => (
  <span aria-hidden className="grid shrink-0 place-items-center overflow-hidden bg-pink font-head leading-none text-onpink" style={{ width: size, height: size, fontSize: size * 0.56 }}>{text.startsWith('/') ? <Sign text={text} className="size-full" /> : <span className="pt-0.5">{text}</span>}</span>
)

type Look = { title: string; icon?: IconName; iconOnly?: boolean; main?: boolean; className?: string }
const look = ({ main, iconOnly, className }: Look) => cx('flex h-12 items-center justify-center gap-2 font-semibold transition active:scale-[.97]',
  main ? 'bg-pink text-onpink hover:brightness-105' : 'bg-card text-text hover:brightness-125', iconOnly ? 'w-12 shrink-0' : 'px-5', className)
const inside = ({ title, icon, iconOnly }: Look) => <>{icon && <Icon name={icon} />}{!iconOnly && title}</>
export const Button = ({ onClick, disabled, ...rest }: Look & Pick<ComponentProps<'button'>, 'onClick' | 'disabled'>) => (
  <button type="button" onClick={onClick} disabled={disabled} aria-label={rest.title} title={rest.iconOnly ? rest.title : undefined} className={look(rest)}>{inside(rest)}</button>
)
export const MAPS: Record<Maps, string> = { google: 'Google Maps', apple: 'Apple Maps' }
/** Trasa w wybranych mapach. Pyta tylko za pierwszym razem, a potem wybór zmienia się w profilu. */
export function RouteLink({ at: [lng, lat], ...rest }: Look & { at: [number, number] }) {
  const chosen = maps.use()
  const route = (one: Maps) => (one === 'apple' ? `https://maps.apple.com/?daddr=${lat},${lng}` : `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`)
  const choose = (event: MouseEvent) => {
    if (chosen) return
    event.preventDefault()
    const guest = window.location.pathname === '/link' // bez profilu nie dałoby się zmienić zapamiętanego wyboru
    ask({
      title: tr('Gdzie otworzyć trasę?'), text: guest ? undefined : tr('Zapamiętamy wybór. Zmienisz go w swoim profilu.'), cancel: tr('Anuluj'),
      choices: (Object.keys(MAPS) as Maps[]).map((one) => ({ label: MAPS[one], run: () => { if (!guest) saveMaps(one); window.open(route(one), '_blank', 'noreferrer') } })),
    })
  }
  return <a href={route(chosen || 'google')} onClick={choose} target="_blank" rel="noreferrer" aria-label={rest.title} title={rest.title} className={look(rest)}>{inside(rest)}</a>
}

export const Empty = ({ icon, title, text, children }: { icon: IconName; title: string; text: string; children?: ReactNode }) => (
  <div className="flex flex-col items-center gap-2 px-6 py-16 text-center">
    <Icon name={icon} size={52} className="text-pink" />
    <h2 className="font-head text-4xl">{title}</h2>
    <p className="mb-3 text-[15px] text-dim">{text}</p>
    {children}
  </div>
)

export const Bar = ({ goal, className = 'h-1.5' }: { goal: Goal; className?: string }) => (
  <span className={cx('mt-1.5 block w-full overflow-hidden rounded-full bg-white/15', className)}><span className="block h-full rounded-full bg-pink transition-[width]" style={{ width: `${Math.min(100, (goal.now / goal.target) * 100)}%` }} /></span>
)

/** Na komputerze każdy panel stoi zaraz za bocznym menu na całą wysokość, a mapa zostaje obok. */
const BESIDE = 'panel left-(--rail) md:inset-y-0 md:right-auto md:h-auto md:w-100 md:border-r md:border-black/50'

/** Pełny ekran zakładki. */
export const Page = ({ title, action, back, className, children }: { title: string; action?: ReactNode; back?: () => void; className?: string; children: ReactNode }) => (
  <main className={cx('fixed inset-y-0 right-0 z-10 overflow-y-auto overscroll-contain px-4 pt-[calc(env(safe-area-inset-top)+16px)] pb-[calc(env(safe-area-inset-bottom)+112px)] sm:pb-6', BESIDE, className)}>
    <header className="mb-3 flex min-h-12 items-center gap-2">
      {back && <Button title={tr('Wróć')} icon="back" iconOnly onClick={back} />}
      <h1 className="grow pt-1 pl-1 font-head text-[44px] leading-none">{title}</h1>
      {action}
    </header>
    {children}
  </main>
)

/** Miejsce okienka na ekranie startowym i przy logowaniu. */
export const START = 'fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+12px)] z-30 mx-auto max-w-md animate-rise md:inset-x-auto md:top-1/2 md:bottom-auto md:left-[max(2.5rem,8vw)] md:w-104 md:-translate-y-1/2'
/** Pasek z przyciskami na dole okienka. */
export const STRIP = 'border-t border-white/15 bg-[#232331] px-5 py-4'

function useEscape(close: () => void) {
  const escape = useEffectEvent(close)
  useEffect(() => {
    const press = (event: KeyboardEvent) => { if (event.key === 'Escape' && !document.querySelector('dialog[open]')) { event.preventDefault(); escape() } } // inaczej to samo naciśnięcie zamyka okienko, które właśnie otworzyło
    window.addEventListener('keydown', press)
    return () => window.removeEventListener('keydown', press)
  }, [])
}

/** Okienko zadania z przewijanym środkiem. Na niskim ekranie zabrakłoby na niego miejsca, więc tam przewija się całe. */
export const TASK = 'mission flex flex-col short:block short:overflow-y-auto short:overscroll-contain'
export const TASK_BODY = 'relative flex min-h-0 flex-col gap-3 overflow-y-auto overscroll-contain px-5 pb-4 *:shrink-0 empty:hidden'
export const TASK_FOOT = cx(STRIP, 'shrink-0 short:sticky short:bottom-0')

/** Okienko zadania na mapie. head i foot: góra i przyciski, które się nie przewijają. Na komputerze stoi tuż obok pinezki, a przy kilku miejscach (`wide`) z boku, żeby ich nie zasłaniać. Miejsce na nie zostawia MapView. */
export function Card({ label, wide, close, head, foot, children }: { label: string; wide?: boolean; close: () => void; head?: ReactNode; foot?: ReactNode; children: ReactNode }) {
  useEscape(close)
  return (
    <main aria-label={label} className={cx(TASK, 'fixed right-3 left-[calc(var(--rail)+12px)] bottom-[calc(env(safe-area-inset-bottom)+12px)] z-30 max-h-[56dvh] animate-rise',
      '[--side:var(--rail)] xl:[--side:calc(var(--rail)+25rem)] md:top-[calc(40dvh-64px)] md:right-auto md:bottom-auto md:max-h-[calc(60dvh-44px)] md:w-100', wide ? 'md:left-[calc(100vw-31rem)]' : 'md:left-[calc((100vw+var(--side)-31rem)/2+3.5rem)]')}>
      {head}
      <div className={TASK_BODY}>{children}</div>
      {foot && <div className={cx(TASK_FOOT, 'flex gap-2')}>{foot}</div>}
    </main>
  )
}

/** Panel nad mapą. Uchwyt w górę powiększa, w dół zmniejsza albo zamyka. */
export function Sheet({ title, label, left, right, close, children }: { title?: string; label?: string; left?: ReactNode; right?: ReactNode; close: () => void; children: ReactNode }) {
  const [tall, setTall] = useState(false)
  const from = useRef(0)
  useEscape(close)
  const drop = (y: number) => {
    const by = y - from.current
    if (by < -24) setTall(true)
    else if (by > 24) { if (tall) setTall(false); else close() }
  }
  return (
    <main aria-label={label ?? title} className={cx('fixed right-0 bottom-0 z-30 flex animate-rise flex-col border-t border-black/50 shadow-2xl transition-[height] md:border-t-0', tall ? 'h-[calc(100dvh-env(safe-area-inset-top)-12px)]' : 'h-[50dvh]', BESIDE)}>
      <header className="relative shrink-0">
        <div className={cx('touch-none md:touch-auto', title ? 'h-18' : 'h-7 md:h-4')} onPointerDown={(event) => { from.current = event.clientY; event.currentTarget.setPointerCapture(event.pointerId) }} onPointerUp={(event) => drop(event.clientY)}>
          <span className="mx-auto block h-2 w-10 translate-y-2 rounded-full border-y-[1.5px] border-transparent bg-white/30 bg-clip-padding md:hidden" />
          {title && <h1 className="pt-5 pr-10 text-center font-head text-2xl max-[359px]:text-lg/8 md:pt-6">{title}</h1>}{/* pr-10: środek między przyciskami, bo prawy jest szerszy */}
        </div>
        <div className="absolute top-4 left-4">{left}</div>
        <div className="absolute top-4 right-4">{right}</div>
      </header>
      <div className="grow overflow-y-auto overscroll-contain px-4 pb-[calc(env(safe-area-inset-bottom)+24px)]">{children}</div>
    </main>
  )
}

export const Section = ({ title, footer, children }: { title?: string; footer?: string; children: ReactNode }) => (
  <section className="mb-5">
    {title && <h2 className="px-1 pb-2 font-head text-xl font-semibold text-text uppercase">{title}</h2>}
    <div className="divide-y divide-line overflow-hidden bg-card">{children}</div>
    {footer && <p className="px-4 pt-2 text-[13px] text-dim">{footer}</p>}
  </section>
)

const ROW = 'flex min-h-13 items-center gap-3 px-4'
export const Row = ({ className, ...rest }: ComponentProps<'div'>) => <div className={cx(ROW, className)} {...rest} />

/** Pole w wierszu formularza. Podpis jest w środku, więc czytnik ekranu dostaje go osobno. Poza <form> „Gotowe” na klawiaturze telefonu tylko ją chowa. */
export const Field = ({ label, className, ...rest }: { label: string } & ComponentProps<'input'>) => (
  <input aria-label={label} placeholder={label} maxLength={80} autoComplete="off" enterKeyHint="done" onKeyDown={(event) => { if (event.key === 'Enter' && !event.nativeEvent.isComposing && !event.currentTarget.form) event.currentTarget.blur() }} className={cx('h-13 w-full min-w-0 bg-transparent px-4', className)} {...rest} />
)
export const Toggle = ({ label, on, disabled, onChange }: { label: string; on: boolean; disabled?: boolean; onChange: (on: boolean) => void }) => (
  <label className={ROW}><span className="grow py-2">{label}</span><input type="checkbox" role="switch" className="switch" checked={on} disabled={disabled} onChange={(event) => onChange(event.target.checked)} /></label>
)
export const Select = ({ label, value, options, onChange }: { label: string; value: string; options: (readonly [string, string])[]; onChange: (value: string) => void }) => (
  <label className={cx(ROW, 'has-focus-visible:bg-white/10')}>
    <span className="shrink-0">{label}</span>
    <select value={value} onChange={(event) => onChange(event.target.value)} className="h-13 min-w-0 grow appearance-none bg-transparent text-right text-ellipsis text-dim outline-none [direction:inherit] [text-align-last:right]">
      {options.map(([id, name]) => <option key={id} value={id} className="bg-ink text-text">{name}</option>)}
    </select>
    <Icon name="next" size={14} className="rotate-90 text-dim" />
  </label>
)

/** Kim jest ta osoba. */
export const RelationPicker = ({ value, onPick }: { value: Relation; onPick: (relation: Relation) => void }) => (
  <Section title={tr('Kto to?')} footer={tr('Druga połówka i rodzina zbierają serduszka za zadania.')}>
    {(Object.keys(RELATIONS) as Relation[]).map((one) => (
      <label key={one} className="flex min-h-13 cursor-pointer items-center px-4 hover:bg-white/5 has-focus-visible:bg-white/10">
        <span className="grow">{RELATIONS[one]}</span>
        <input type="radio" name="relation" checked={value === one} onChange={() => onPick(one)} className="sr-only" />
        {value === one && <Icon name="check" className="text-pink" />}
      </label>
    ))}
  </Section>
)

/** Kończy od razu, chyba że czegoś brakuje do celu albo na liście. */
export function useTaskActions(task: Task | undefined) {
  const { back } = useNav()
  return {
    finish: () => {
      if (!task) return
      const end = () => { back(); finish(task) }
      const left = missing(task)
      if (!left) return end()
      ask({ ...left, cancel: tr('Wróć'), choices: [{ label: tr('Zakończ'), kind: 'main', run: end }] })
    },
    remove: () => task && ask({ title: tr('{0} zadanie „{1}”?', task.from ? tr('Odrzucić') : tr('Usunąć'), task.title), text: task.group ? tr('Zniknie u całej grupy.') : task.from && tr('Osoba, która je zleciła, dowie się o tym.'), cancel: tr('Anuluj'), choices: [
      { label: task.from ? tr('Odrzuć') : tr('Usuń'), kind: 'danger', run: () => { back(); update((state) => ({ ...state, tasks: state.tasks.filter((t) => t.id !== task.id) })) } }] }),
  }
}
