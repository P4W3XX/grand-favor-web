'use client'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { clearHistory } from '../../cloud'
import { locale, tr } from '../../lang'
import { dayText, type Past } from '../../logic'
import { pastUrl, useNav } from '../../nav'
import { ask, useApp } from '../../store'
import { Fact, Head } from '../../TaskParts'
import { Badge, Button, Card, cx, Empty, Icon, Page, Section, taskBadge } from '../../ui'

/** Wykonane zadania po dniach. Kliknięte pokazuje się na mapie. */
export default function History() {
  const id = useSearchParams().get('id')
  const { history = [] } = useApp()
  const { replace } = useNav()
  const open = history.find((past) => past.id === id)
  const days = [...new Set(history.map((past) => dayText(past.doneAt)))]
  const clear = () => ask({ title: tr('Wyczyścić historię?'), text: tr('Zniknie lista wykonanych zadań i ich ślady na mapie. Serduszka zostaną.'), cancel: tr('Anuluj'), choices: [{ label: tr('Wyczyść'), kind: 'danger', run: () => { replace('/history'); clearHistory() } }] })
  return (
    <>
      <Page title={tr('Historia')} back={() => replace('/tasks')} className={open && 'max-xl:hidden'} action={history.length > 0 && <Button title={tr('Wyczyść historię')} icon="trash" iconOnly onClick={clear} />}>
        {!history.length && <Empty icon="history" title={tr('Jeszcze nic')} text={tr('Tu trafią wykonane zadania, Twoje i te zlecone znajomym.')} />}
        {days.map((day) => <Section key={day} title={day}>{history.filter((past) => dayText(past.doneAt) === day).map((past) => <PastRow key={past.id} past={past} open={past === open} swap={!!open} />)}</Section>)}
      </Page>
      {open && <PastCard past={open} />}
    </>
  )
}

const hour = (time: number) => new Date(time).toLocaleTimeString(locale, { timeStyle: 'short' })

function PastRow({ past, open, swap }: { past: Past; open: boolean; swap: boolean }) {
  const state = useApp()
  return (
    <Link href={pastUrl(past.id)} replace={swap} aria-current={open || undefined} className={cx('flex min-h-16 items-center gap-4 px-4 py-3 hover:picked active:picked', open && 'picked')}>
      <Badge {...taskBadge(past, state)} />
      <span className="min-w-0 grow">
        <span className="block break-words">{past.title}</span>
        <span className="block text-[15px] text-dim">{[hour(past.doneAt), past.group?.name, past.by ?? state.people.find((p) => p.id === (past.doer ?? past.from))?.name].filter(Boolean).join(' · ')}</span>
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
    <Card label={past.title} close={back} head={<Head sign={taskBadge(past, state).text} group={!!past.group} title={past.title} close={back} />}>
      {fan && <p className="flex items-center gap-2"><Icon name="heart" size={22} className="text-[#f0588f]" />{fan} {tr('to docenia')}</p>}
      <dl>
        <Fact name={tr('Wykonane')}>{dayText(past.doneAt)}, {hour(past.doneAt)}</Fact>
        {from && <Fact name={tr('Kto zlecił')}>{from}</Fact>}
        {past.group && <Fact name={tr('Grupa')}>{past.group.name}</Fact>}
        {(doer || past.group) && <Fact name={tr('Kto zrobił')}>{doer ?? past.by ?? tr('Ty')}</Fact>}
      </dl>
    </Card>
  )
}
