'use client'
import Link from 'next/link'
import { usePathname, useSearchParams } from 'next/navigation'
import { tr } from './lang'
import { distance, progress, type Task } from './logic'
import { taskUrl, useNav } from './nav'
import { useApp } from './store'
import { Badge, Bar, Button, cx, Empty, Page, Section, taskBadge } from './ui'

/** Lista zadań. Na dużym ekranie zostaje też obok otwartego zadania, żeby dało się przeskakiwać między nimi. */
export function TaskList() {
  const path = usePathname()
  const { tasks, groups = [] } = useApp()
  const { push } = useNav()
  const mine = tasks.filter((t) => !t.doer && !t.group), others = tasks.filter((t) => t.doer)
  if (path !== '/tasks' && path !== '/task') return null
  return (
    <Page title={tr('Zadania')} action={<Button title={tr('Historia misji')} icon="history" iconOnly onClick={() => push('/history')} />} className={path === '/task' ? 'max-xl:hidden' : undefined}>
      {!tasks.length && (
        <Empty icon="done" title={tr('Czysto')} text={tr('Dodaj zwykłe zadanie, listę albo cel do uzbierania.')}>
          <Button main title={tr('Dodaj zadanie')} icon="plus" onClick={() => push('/add')} />
        </Empty>
      )}
      {mine.length > 0 && <Section title={tr('Twoje')}>{mine.map((task) => <TaskRow key={task.id} task={task} />)}</Section>}
      {groups.map(({ id, name }) => { const shared = tasks.filter((t) => t.group?.id === id); return shared.length > 0 && <Section key={id} title={name}>{shared.map((task) => <TaskRow key={task.id} task={task} />)}</Section> })}
      {others.length > 0 && <Section title={tr('Zlecone znajomym')}>{others.map((task) => <TaskRow key={task.id} task={task} />)}</Section>}
    </Page>
  )
}

export function TaskRow({ task }: { task: Task }) {
  const state = useApp()
  const path = usePathname()
  const open = useSearchParams().get('id') === task.id
  const facts = [task.fresh && tr('Nowe'), state.people.find((p) => p.id === (task.doer ?? task.from))?.name ?? task.by, progress(task), task.at && distance(state.me, task.at)].filter(Boolean).join(' · ')
  return (
    <Link href={taskUrl(task.id)} replace={path === '/task'} aria-current={open || undefined} className={cx('flex min-h-16 items-center gap-4 px-4 py-3 hover:picked active:picked', open && 'picked')}>
      <Badge {...taskBadge(task, state)} />
      <span className="min-w-0 grow">
        <span className="block break-words">{task.title}</span>
        {facts && <span className="block text-[15px] text-dim">{facts}</span>}
        {task.goal && <Bar goal={task.goal} />}
      </span>
    </Link>
  )
}
