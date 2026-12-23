'use client'
import Link from 'next/link'
import { usePathname, useSearchParams } from 'next/navigation'
import { distance, progress, type Task } from './logic'
import { taskUrl, useNav } from './nav'
import { useApp } from './store'
import { Badge, Bar, Button, cx, Empty, Page, Section, taskBadge } from './ui'

/** Lista zadań. Na dużym ekranie zostaje też obok otwartego zadania, żeby dało się przeskakiwać między nimi. */
export function TaskList() {
  const path = usePathname()
  const { tasks } = useApp()
  const { push } = useNav()
  const mine = tasks.filter((t) => !t.doer), others = tasks.filter((t) => t.doer)
  if (path !== '/tasks' && path !== '/task') return null
  return (
    <Page title="Zadania" action={<Button title="Historia misji" icon="history" iconOnly onClick={() => push('/history')} />} className={path === '/task' ? 'max-xl:hidden' : undefined}>
      {!tasks.length && (
        <Empty icon="done" title="Czysto" text="Dodaj zwykłe zadanie, listę albo cel do uzbierania.">
          <Button main title="Dodaj zadanie" icon="plus" onClick={() => push('/add')} />
        </Empty>
      )}
      {mine.length > 0 && <Section title="Twoje">{mine.map((task) => <TaskRow key={task.id} task={task} />)}</Section>}
      {others.length > 0 && <Section title="Zlecone znajomym">{others.map((task) => <TaskRow key={task.id} task={task} />)}</Section>}
    </Page>
  )
}

function TaskRow({ task }: { task: Task }) {
  const state = useApp()
  const path = usePathname()
  const open = useSearchParams().get('id') === task.id
  const facts = [task.fresh && 'Nowe', state.people.find((p) => p.id === (task.doer ?? task.from))?.name, progress(task), task.at && distance(state.me, task.at)].filter(Boolean).join(' · ')
  return (
    <Link href={taskUrl(task.id)} replace={path === '/task'} aria-current={open || undefined} className={cx('flex min-h-16 items-center gap-4 px-4 py-3 max-sm:hover:bg-white/5 max-sm:active:bg-white/10 sm:hover:picked', open && 'picked')}>
      <Badge {...taskBadge(task, state)} />
      <span className="min-w-0 grow">
        <span className="block break-words">{task.title}</span>
        {facts && <span className="block text-[15px] text-dim">{facts}</span>}
        {task.goal && <Bar goal={task.goal} />}
      </span>
    </Link>
  )
}
