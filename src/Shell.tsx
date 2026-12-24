'use client'
import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { use, useEffect, useEffectEvent, useRef, type ReactNode } from 'react'
import { browser } from 'react-dom'
import { cloud, news, readNews, watchAccount } from './cloud'
import { FirstProfile } from './FirstProfile'
import type { IconName } from './icons'
import { lang, tr } from './lang'
import { tempNick } from './logic'
import { MapView } from './MapView'
import { taskUrl, useNav } from './nav'
import { ask, done, question, signedIn, tour, useApp, type Choice } from './store'
import { cx, Face, Icon, myBadge } from './ui'
import { TaskList } from './TaskList'
import { Tour } from './Tour'
import { Welcome } from './Welcome'

const TABS: [string, IconName, string][] = [['/', 'map', tr('Mapa')], ['/tasks', 'list', tr('Zadania')], ['/people', 'people', tr('Znajomi')]]

export function Shell({ children }: { children: ReactNode }) {
  use(browser('Zadania są zapisane w przeglądarce.'))
  const { started, profile } = useApp()
  const signed = signedIn.use()
  const showTour = tour.use()
  const { prefetch } = useRouter()
  const path = usePathname()
  const panel = path === '/login' || path === '/privacy' // tylko one działają bez konta
  useEffect(watchAccount, [])
  useEffect(() => { document.documentElement.lang = lang }, [])
  useEffect(() => { for (const path of ['/task', '/history', '/add', '/shop', '/contact', '/group', '/people/account', '/people/person', '/people/group']) prefetch(path) }, [prefetch])
  return (
    <>
      {path === '/link' ? children : signed && profile && tempNick(profile.nick) ? <div className="[--rail:0px]"><MapView /><FirstProfile /></div> : (cloud ? signed : started) ? <><MapView /><Tabs /><TaskList />{children}<News />{showTour && <Tour />}</> : <><Welcome covered={panel} />{panel && <div className="[--rail:0px]">{children}</div>}</>}
      <Done />
      <Dialog />
    </>
  )
}

/** Na telefonie pasek na dole, a na szerszym ekranie boczne menu na całą wysokość. */
function Tabs() {
  const path = usePathname()
  const id = useSearchParams().get('id')
  const card = path === '/task' || (path === '/history' && id)
  const state = useApp()
  const dots: Record<string, string | false | undefined> = { '/tasks': state.tasks.some((t) => t.fresh) && tr('Nowe zadanie'), '/people': (state.people.some((p) => p.status === 'received') || state.groups?.some((g) => g.by)) && tr('Nowe zaproszenie') }
  const on = path.startsWith('/people') || ['/contact', '/group', '/privacy', '/login'].includes(path) ? '/people' : ['/tasks', '/task', '/history'].includes(path) ? '/tasks' : '/'
  return (
    <nav aria-label={tr('Główne')} className={cx('fixed inset-x-4 bottom-[calc(env(safe-area-inset-bottom)+12px)] z-20 flex gap-3 sm:panel sm:inset-y-0 sm:right-auto sm:left-0 sm:w-(--rail) sm:flex-col sm:gap-0 sm:overflow-y-auto sm:border-r sm:border-black/50 sm:pl-[env(safe-area-inset-left)]', card && 'max-sm:hidden')}>{/* na telefonie prześwitywałby przez okienko zadania */}
      <div className="flex h-16 grow rounded-full p-1 max-sm:glass sm:contents">
        {TABS.map(([href, icon, label]) => (
          <Link key={href} href={href} aria-current={href === on ? 'page' : undefined} className={cx('flex grow basis-0 flex-col items-center justify-center rounded-full text-[11px] font-semibold sm:h-19 sm:grow-0 sm:basis-auto sm:shrink-0 sm:gap-1 sm:rounded-none sm:border-l-4 sm:pr-1 sm:font-head sm:uppercase sm:text-[15px] sm:leading-none',
            href === on ? 'max-sm:bg-white/10 max-sm:text-pink sm:picked sm:border-[#f17ca9]' : 'hover:bg-white/5 sm:border-transparent sm:hover:bg-white/10')}>
            <span className="relative"><Icon name={icon} size={24} />{dots[href] && <span role="img" aria-label={dots[href]} className="absolute -top-1 -right-2 size-3 rounded-full border-2 border-[#1b1a24] bg-[#ffd23f]" />}</span>{label}
          </Link>
        ))}
      </div>
      <Link href="/add" replace={!!card} aria-label={tr('Dodaj zadanie')} title={tr('Dodaj zadanie')} className="grid size-16 place-items-center rounded-full text-white max-sm:glass hover:text-pink sm:order-first sm:mx-auto sm:my-5 sm:size-13 sm:shrink-0 sm:rounded-none sm:bg-[#f584ae] sm:text-[#1b1a24] sm:hover:bg-white sm:hover:text-[#1b1a24]"><Icon name="plus" size={26} /></Link>
      <Link href="/people/account" aria-label={tr('Twój profil')} title={tr('Twój profil')} className="mx-auto mt-auto mb-5 hover:brightness-110 max-sm:hidden"><Face text={myBadge(state)} size={44} /></Link>
    </nav>
  )
}

/** Wielkie "Zadanie wykonane" jak po misji. */
function Done() {
  const task = done.use()
  useEffect(() => {
    if (!task) return
    const hide = setTimeout(() => done.set(undefined), 2700)
    return () => clearTimeout(hide)
  }, [task])
  return (
    <div role="status" className="pointer-events-none fixed inset-x-0 top-[26%] z-40">
      {task && (
        <div className="animate-done bg-[linear-gradient(90deg,transparent,rgb(23_23_36/.95)_25%,rgb(23_23_36/.95)_75%,transparent)] py-4 text-center">
          <p className="font-head text-5xl text-pink">{tr('Zadanie wykonane')}</p>
          <p className="flex items-center justify-center gap-1.5">{task.name ? <>{task.name} {tr('to docenia')} <Icon name="heart" className="text-pink" /></> : task.title}</p>
          {task.level && <p className="mt-1 font-head text-2xl text-white">{tr('Nowy poziom:')} {task.level}</p>}
        </div>
      )}
    </div>
  )
}

function Dialog() {
  const asked = question.use()
  const box = useRef<HTMLDialogElement>(null)
  useEffect(() => { if (asked) box.current!.showModal(); else box.current!.close() }, [asked])
  const typed = useRef<HTMLInputElement>(null)
  const pick = (choice?: Choice) => { const text = typed.current?.value ?? ''; question.set(undefined); choice?.run(text) }
  return (
    <dialog ref={box} aria-labelledby="pytanie" onClose={() => { if (!box.current?.open) question.set(undefined) }} onClick={(event) => { if (event.target === box.current) pick() }}
      className="m-auto w-[min(22rem,calc(100vw-2rem))] mission backdrop:bg-black/50">
      {asked && (
        <div className="flex flex-col gap-3 px-5 pt-6">
          <h2 id="pytanie" className="font-gta text-[27px] leading-[1.1] font-semibold tracking-[.02em] text-balance break-words text-white uppercase">{asked.title}</h2>
          {asked.text && <p className="text-[17px] break-words whitespace-pre-line">{asked.text}</p>}
          {asked.input && <input ref={typed} autoFocus inputMode="decimal" maxLength={12} aria-label={asked.input} placeholder={asked.input} enterKeyHint="done" onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); pick(asked.choices[0]) } }} className="h-12 border border-white/40 bg-black/20 px-4 focus:border-[#f584ae]" />}
          <div className="-mx-5 mt-2 grid grid-cols-2 gap-2 border-t border-white/15 bg-[#232331] px-5 py-4 text-[17px] font-semibold *:min-h-12 *:px-3 *:py-2 *:transition *:active:scale-[.97]">
            {asked.choices.map((choice) => (
              <button key={choice.label} type="button" onClick={() => pick(choice)} className={cx(choice.kind === 'main' ? 'bg-pink text-onpink hover:brightness-105' : 'bg-card hover:brightness-125', choice.kind === 'danger' && 'text-[#ff7a72]', asked.choices.length > 2 && 'col-span-2')}>{choice.label}</button>
            ))}
            <button type="button" onClick={() => pick()} className={cx(asked.choices.length > 1 ? 'text-dim hover:text-white' : 'bg-card hover:brightness-125', asked.choices.length !== 1 && 'col-span-2')}>{asked.cancel}</button>
          </div>
        </div>
      )}
    </dialog>
  )
}

const NEWS = { done: tr('Zadanie wykonane'), refused: tr('Zadanie odrzucone') }
/** Co zrobili znajomi. O wykonanych i odrzuconych zadaniach mówi okienko, a nowe mają kółko, dopóki ktoś ich nie otworzy. */
function News() {
  const list = news.use().flatMap(({ kind, ...rest }) => (kind === 'new' ? [] : [{ ...rest, kind }]))
  const some = list.length > 0
  const busy = !!question.use()
  const { push } = useNav()
  const show = useEffectEvent(() => {
    const [one] = list
    const alone = list.length === 1
    ask({
      title: alone ? NEWS[one.kind] : tr('Co nowego'), text: list.map(({ kind, who, title }) => (alone ? `${who}: ${title}` : `${NEWS[kind]}\n${who}: ${title}`)).join('\n\n'), cancel: 'OK',
      choices: list.every((n) => n.kind === 'done') ? [] : [{ label: alone ? tr('Pokaż zadanie') : tr('Pokaż zadania'), kind: 'main', run: () => push(alone ? taskUrl(one.id) : '/tasks') }],
    })
    readNews(list.map((n) => n.id))
  })
  useEffect(() => { if (some && !busy) show() }, [some, busy])
  return null
}
