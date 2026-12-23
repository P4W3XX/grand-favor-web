'use client'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { clearHistory } from '../../cloud'
import { dayText, type Past } from '../../logic'
import { pastUrl, useNav } from '../../nav'
import { ask, useApp } from '../../store'
import { Fact, HEAD } from '../../TaskParts'
import { Badge, Button, Card, cx, Empty, Icon, Page, Section, Sign, taskBadge } from '../../ui'

/** Wykonane zadania po dniach. Kliknięte pokazuje się na mapie. */
export default function History() {
  const id = useSearchParams().get('id')
  const { history = [] } = useApp()
  const { replace } = useNav()
  const open = history.find((past) => past.id === id)
  const days = [...new Set(history.map((past) => dayText(past.doneAt)))]
  const clear = () => ask({ title: 'Wyczyścić historię?', text: 'Zniknie lista wykonanych zadań i ich ślady na mapie. Serduszka zostaną.', cancel: 'Anuluj', choices: [{ label: 'Wyczyść', kind: 'danger', run: () => { replace('/history'); clearHistory() } }] })
  return (
    <>
      <Page title="Historia" back={() => replace('/tasks')} className={open && 'max-xl:hidden'} action={history.length > 0 && <Button title="Wyczyść historię" icon="trash" iconOnly onClick={clear} />}>
        {!history.length && <Empty icon="history" title="Jeszcze nic" text="Tu trafią wykonane zadania, Twoje i te zlecone znajomym." />}
        {days.map((day) => <Section key={day} title={day}>{history.filter((past) => dayText(past.doneAt) === day).map((past) => <PastRow key={past.id} past={past} open={past === open} swap={!!open} />)}</Section>)}
      </Page>
      {open && <PastCard past={open} />}
    </>
  )
}

const hour = (time: number) => new Date(time).toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' })

function PastRow({ past, open, swap }: { past: Past; open: boolean; swap: boolean }) {
  const state = useApp()
  return (
    <Link href={pastUrl(past.id)} replace={swap} aria-current={open || undefined} className={cx('flex min-h-16 items-center gap-4 px-4 py-3 max-sm:hover:bg-white/5 max-sm:active:bg-white/10 sm:hover:picked', open && 'picked')}>
      <Badge {...taskBadge(past, state)} />
      <span className="min-w-0 grow">
        <span className="block break-words">{past.title}</span>
        <span className="block text-[15px] text-dim">{[hour(past.doneAt), state.people.find((p) => p.id === (past.doer ?? past.from))?.name].filter(Boolean).join(' · ')}</span>
      </span>
    </Link>
  )
}

function PastCard({ past }: { past: Past }) {
  const state = useApp()
  const { back } = useNav()
  const name = (id?: string | null) => state.people.find((p) => p.id === id)?.name
  const fan = name(past.fan), doer = name(past.doer), from = name(past.from)
  return (
    <Card label={past.title} close={back}>
      <header className="flex items-center gap-3">
        <span aria-hidden className={cx(HEAD, 'grid size-13 shrink-0 place-items-center border border-[#f9b3cd] bg-[#c65583] text-[28px] leading-none text-white')}><Sign text={taskBadge(past, state).text} className="size-full" /></span>
        <h1 className={cx(HEAD, 'min-w-0 grow text-[31px] leading-none break-words text-white')}>{past.title}</h1>
        <button type="button" aria-label="Zamknij" title="Zamknij" onClick={back} className="-mt-3 -mr-3 grid size-11 shrink-0 place-items-center self-start text-white/60 hover:text-white"><Icon name="close" size={18} /></button>
      </header>
      {fan && <p className="flex items-center gap-2"><Icon name="heart" size={22} className="text-[#f0588f]" />{fan} to docenia</p>}
      <dl>
        <Fact name="Wykonane">{dayText(past.doneAt)}, {hour(past.doneAt)}</Fact>
        {from && <Fact name="Kto zlecił">{from}</Fact>}
        {doer && <Fact name="Kto zrobił">{doer}</Fact>}
      </dl>
    </Card>
  )
}
