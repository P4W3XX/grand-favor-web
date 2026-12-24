'use client'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { tr } from './lang'
import { allDone, amount, count, parseAmount, steps, type Goal, type Item, type Shop } from './logic'
import { ask, tell } from './store'
import { Bar, Button, Crew, cx, Icon, RouteLink, Sign } from './ui'

// Kawałki okienka zadania, wspólne dla właściciela i osoby z linkiem.
export const HEAD = 'font-gta font-semibold uppercase tracking-[.02em]'
/** Góra okienka: znak osoby albo grupy i tytuł. */
export const Head = ({ sign, group, title, close }: { sign: string; group?: boolean; title: string; close?: () => void }) => (
  <header className="flex shrink-0 items-center gap-3 px-5 pt-5 pb-3">
    <span aria-hidden className={cx(HEAD, 'relative grid size-13 shrink-0 place-items-center border border-[#f9b3cd] bg-[#c65583] text-[28px] leading-none text-white')}><Sign text={sign} className="size-full" />{group && <Crew />}</span>
    <h1 className={cx(HEAD, 'min-w-0 grow text-[31px] leading-none break-words text-white')}>{title}</h1>
    {close && <button type="button" aria-label={tr('Zamknij')} title={tr('Zamknij')} onClick={close} className="-mt-3 -mr-3 grid size-11 shrink-0 place-items-center self-start text-white/60 hover:text-white"><Icon name="close" size={18} /></button>}
  </header>
)
/** Wiersz z podpisem po lewej i wartością po prawej. */
export const Fact = ({ name, children }: { name: string; children: ReactNode }) => <div className="flex items-baseline justify-between gap-4 border-b border-white/20 py-1.5 last:border-0"><dt className={cx(HEAD, 'text-xl')}>{name}</dt><dd className={cx(HEAD, 'min-w-0 truncate text-right text-xl text-[#f584ae]')}>{children}</dd></div>
export const Fan = ({ name }: { name: string }) => <p className="flex items-center gap-2"><span className="flex items-center text-[#f0588f]"><b className="text-base">+</b><Icon name="heart" size={22} /></span>{name} {tr('to doceni')}</p>

/** Szare tło listy, a w nim wiersze. */
export const List = ({ children }: { children: ReactNode }) => <div className="divide-y divide-white/15 bg-white/5">{children}</div>
/** Rzecz do odhaczenia. children: przycisk po prawej */
export const Check = ({ item, onChange, children }: { item: Item; onChange: () => void; children?: ReactNode }) => (
  <div className="flex items-center pr-1 hover:bg-white/5">
    <label className="flex min-h-12 min-w-0 grow cursor-pointer items-center gap-3 px-3 py-2 has-focus-visible:bg-white/10">
      <input type="checkbox" checked={item.done} onChange={onChange} className="sr-only" />
      <span className="grid size-6.5 shrink-0 place-items-center border border-white/60 bg-black/20">{item.done && <Icon name="check" size={18} />}</span>
      <span className={cx('min-w-0 break-words', item.done && 'text-dim line-through')}>{item.text}</span>
    </label>
    {children}
  </div>
)

/** Sklep z listy zadania. Nagłówek zwija i rozwija to, co w nim kupić. Na start zwinięte są sklepy, w których wszystko już kupione, a gdy jeden dotknięto na mapie (`focus`), to wszystkie poza nim. */
export function ShopPart({ shop, items, focus, far, edit, children }: { shop: Shop; items: Item[]; focus?: string; far?: string; edit?: () => void; children: ReactNode }) {
  const mine = focus === shop.id, bought = allDone(items)
  const [open, setOpen] = useState(focus ? mine : !bought)
  const top = useRef<HTMLDivElement>(null)
  useEffect(() => { if (mine) top.current?.scrollIntoView() }, [mine])
  return (
    <List>
      <div ref={top} className={cx('flex items-center gap-1 bg-white/5 py-2 pr-2 pl-3', mine && 'shadow-[inset_4px_0_0_var(--color-pink)]')}>
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-12 min-w-0 grow items-center gap-3 text-left">
          <Icon name={bought ? 'checked' : 'cart.fill'} size={24} className="text-pink" />
          <span className="min-w-0"><span className={cx(HEAD, 'block truncate text-xl leading-6')}>{shop.name}</span><span className="block text-[15px] text-dim">{[items.length > 0 && count(items), far].filter(Boolean).join(' · ')}</span></span>
          <Icon name="next" size={14} className={cx('text-dim transition-transform', open && 'rotate-90')} />
        </button>
        {edit && <button type="button" aria-label={tr('Zmień sklep: {0}', shop.name)} title={tr('Zmień sklep')} onClick={edit} className="grid size-11 shrink-0 place-items-center text-dim hover:text-text"><Icon name="edit" /></button>}
        <RouteLink title={tr('Wyznacz cel: {0}', shop.name)} icon="route" iconOnly at={shop.at} />
      </div>
      {open && children}
    </List>
  )
}

export function Progress({ goal, add }: { goal: Goal; add: (by: number) => void }) {
  const reached = goal.now >= goal.target
  const run = (sign: number) => (typed: string) => {
    const value = parseAmount(typed)
    if (value) add(sign * value)
    else tell(tr('Wpisz liczbę'), tr('Na przykład 50 albo 12,50.'))
  }
  return (
    <div className="flex flex-col gap-2">
      <p role="progressbar" aria-label={tr('Postęp')} aria-valuemin={0} aria-valuemax={goal.target} aria-valuenow={Math.min(goal.now, goal.target)} aria-valuetext={tr('{0} z {1}', amount(goal.now), amount(goal.target, goal.unit))} className="flex flex-wrap items-baseline gap-2">
        <span className={cx(HEAD, 'text-[31px] leading-none')}>{amount(goal.now, goal.unit)}</span>
        <span className={cx('text-[15px]', reached ? 'text-pink' : 'text-dim')}>{reached ? tr('Cel {0} osiągnięty', amount(goal.target, goal.unit)) : tr('z {0}', amount(goal.target, goal.unit))}</span>
      </p>
      <Bar goal={goal} className="h-3 rounded-none! border border-[#1b1a24]" />
      <div className="mt-1 flex flex-wrap gap-2">
        {steps(goal.target).map((step) => <Button key={step} title={`+${amount(step)}`} onClick={() => add(step)} />)}
        <Button title={tr('Inna ilość')} onClick={() => ask({ title: tr('Ile dodać albo odjąć?'), input: goal.unit || tr('Ilość'), cancel: tr('Anuluj'), choices: [{ label: tr('Dodaj'), kind: 'main', run: run(1) }, { label: tr('Odejmij'), run: run(-1) }] })} />
      </div>
    </div>
  )
}
