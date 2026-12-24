'use client'
import { useSearchParams } from 'next/navigation'
import { deleteGroup, leaveGroup } from '../../../cloud'
import { tr } from '../../../lang'
import { CREW, initials, type Group, type Member } from '../../../logic'
import { url, useNav } from '../../../nav'
import { ask, useApp } from '../../../store'
import { TaskRow } from '../../../TaskList'
import { Button, Empty, Face, Icon, myBadge, Page, Section } from '../../../ui'

const ROLES = { owner: tr('Zarządza grupą'), member: tr('W grupie'), invited: tr('Czeka na zgodę') }

export default function GroupPage() {
  const id = useSearchParams().get('id')
  const group = useApp().groups?.find((g) => g.id === id && !g.by)
  const { push, replace } = useNav()
  const back = () => replace('/people')
  const boss = !!group?.members.some((m) => m.me && m.role === 'owner')
  return (
    <Page title={tr('Grupa')} back={back} action={boss && <Button title={tr('Edytuj grupę i zaproś osoby')} icon="edit" iconOnly onClick={() => push(url('/group', { id }))} />}>
      {group ? <Details group={group} boss={boss} /> : <Empty icon="people" title={tr('Nie ma tej grupy')} text={tr('Ktoś ją usunął albo nie ma Cię już w niej.')}><Button title={tr('Pokaż znajomych')} onClick={back} /></Empty>}
    </Page>
  )
}

const LINE = 'flex min-h-13 w-full items-center gap-3 px-4 text-left hover:bg-white/5'

function Details({ group: { id, name, members }, boss }: { group: Group; boss: boolean }) {
  const state = useApp()
  const { push, replace } = useNav()
  const tasks = state.tasks.filter((t) => t.group?.id === id)
  const kick = (m: Member) => ask({ title: m.role === 'invited' ? tr('Cofnąć zaproszenie: {0}?', m.name) : tr('Usunąć z grupy: {0}?', m.name), text: m.role === 'invited' ? undefined : tr('Ta osoba przestanie widzieć wspólne zadania. Zadania, które dodała, zostaną.'), cancel: tr('Anuluj'), choices: [{ label: m.role === 'invited' ? tr('Cofnij') : tr('Usuń'), kind: 'danger', run: () => leaveGroup(id, m.user) }] })
  const others = members.some((m) => !m.me && m.role !== 'invited')
  const leave = () => ask({ title: tr('Opuścić grupę „{0}”?', name), text: others ? tr('Przestaniesz widzieć wspólne zadania. Zadania, które są od Ciebie, zostaną w grupie.') : tr('Nie ma w niej nikogo innego, więc grupa zniknie razem z zadaniami.'), cancel: tr('Anuluj'), choices: [{ label: tr('Opuść'), kind: 'danger', run: () => { replace('/people'); leaveGroup(id) } }] })
  const remove = () => ask({ title: tr('Usunąć grupę „{0}”?', name), text: tr('Zniknie u wszystkich{0}. Tego nie da się cofnąć.', tasks.length ? tr(' razem ze wspólnymi zadaniami ({0})', tasks.length) : ''), cancel: tr('Anuluj'), choices: [{ label: tr('Usuń'), kind: 'danger', run: () => { replace('/people'); deleteGroup(id) } }] })
  return (
    <>
      <div className="mb-6 flex flex-col items-center gap-3 text-center">
        <Face text={initials(name)} size={108} />
        <h2 className="max-w-full font-head text-[44px] leading-none break-words">{name}</h2>
      </div>
      <Section title={tr('Wspólne zadania')} footer={tr('Każdy z grupy może je dodawać, zmieniać i kończyć.')}>
        {tasks.map((task) => <TaskRow key={task.id} task={task} />)}
        <button type="button" onClick={() => push(url('/add', { doer: id }))} className={`${LINE} text-pink`}><Icon name="plus" />{tr('Dodaj zadanie')}</button>
      </Section>
      <Section title={tr('Osoby {0}/{1}', members.length, CREW)}>
        {members.map((m) => (
          <div key={m.user} className="flex min-h-16 items-center gap-4 px-4 py-2">
            <Face text={m.me ? myBadge(state) : m.emoji ?? initials(m.name.replace(/^@/, ''))} />
            <span className="min-w-0 grow"><span className="block truncate">{m.name}</span><span className="block text-[15px] text-dim">{ROLES[m.role]}</span></span>
            {boss && !m.me && <Button title={m.role === 'invited' ? tr('Cofnij zaproszenie: {0}', m.name) : tr('Usuń z grupy: {0}', m.name)} icon="close" iconOnly onClick={() => kick(m)} />}
          </div>
        ))}
        {boss && members.length < CREW && <button type="button" onClick={() => push(url('/group', { id }))} className={`${LINE} text-pink`}><Icon name="addPerson" />{tr('Zaproś osoby')}</button>}
      </Section>
      <Section>
        <button type="button" onClick={leave} className={LINE}>{tr('Opuść grupę')}</button>
        {boss && <button type="button" onClick={remove} className={`${LINE} text-[#ff7a72]`}>{tr('Usuń grupę')}</button>}
      </Section>
    </>
  )
}
