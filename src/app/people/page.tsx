'use client'
import Link from 'next/link'
import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { accept, joinGroup, leaveGroup } from '../../cloud'
import { tr } from '../../lang'
import { bond, CREW, fullName, initials, profileOf, RELATIONS, removePerson, type Group, type Person, type Relation } from '../../logic'
import { url, useNav } from '../../nav'
import { ask, update, useApp } from '../../store'
import { Button, Empty, Face, Icon, myBadge, Page, personInitials, Section } from '../../ui'

export default function People() {
  const state = useApp()
  const { push } = useNav()
  const profile = profileOf(state)
  const waiting = state.people.filter((p) => p.status), people = state.people.filter((p) => !p.status)
  const groups = state.groups ?? [], calls = groups.filter((g) => g.by), mine = groups.filter((g) => !g.by)
  const crews = mine.length > 0 || (!!state.groups && people.some((p) => p.user)) // grupę zakłada się ze znajomymi, którzy mają konto
  return (
    <Page title={tr('Znajomi')} action={<Button title={tr('Dodaj osobę')} icon="addPerson" iconOnly onClick={() => push('/contact')} />}>
      <Section>
        <Link href="/people/account" className="flex items-center gap-4 px-4 py-3 hover:bg-white/5">
          <Face text={myBadge(state)} size={56} />
          <span className="min-w-0 grow">
            <span className="block truncate">{fullName(profile) || tr('Twój profil')}</span>
            <span className="block truncate text-[15px] text-dim">{profile.nick ? `@${profile.nick}` : tr('Dodaj nick, imię i ikonkę')}</span>
          </span>
          <Icon name="next" size={16} className="text-dim" />
        </Link>
      </Section>
      {waiting.length + calls.length > 0 && <Section title={tr('Zaproszenia')}>{calls.map((group) => <GroupCall key={group.id} group={group} />)}{waiting.map((person) => <Invitation key={person.id} person={person} />)}</Section>}
      {crews && <Section title={tr('Grupy')}>
        {mine.map((group) => <GroupRow key={group.id} group={group} />)}
        <Link href="/group" className="flex min-h-13 items-center gap-3 px-4 text-pink hover:bg-white/5"><Icon name="plus" />{tr('Nowa grupa')}</Link>
      </Section>}
      {people.length > 0
        ? <Section title={crews ? tr('Osoby') : undefined}>{people.map((person) => <PersonRow key={person.id} person={person} />)}</Section>
        : !waiting.length && <Empty icon="people" title={tr('Pusto')} text={tr('Dodaj kogoś, komu zlecisz zadanie albo kto je doceni.')}><Button main title={tr('Dodaj osobę')} icon="addPerson" onClick={() => push('/contact')} /></Empty>}
    </Page>
  )
}

const drop = (person: Person) => update((state) => removePerson(state, person.id))

/** Osoba na liście. Kliknięcie otwiera jej profil. */
const PersonLink = ({ person, text, children }: { person: Person; text: string; children?: ReactNode }) => (
  <Link href={url('/people/person', { id: person.id })} className="flex min-w-0 grow items-center gap-4 self-stretch py-2 pr-3 pl-4 hover:bg-white/5">
    <Face text={person.emoji ?? personInitials(person)} />
    <span className="min-w-0 grow"><span className="block truncate">{person.name}</span><span className="block text-[15px] text-dim">{text}</span></span>
    {children}
  </Link>
)

function GroupRow({ group: { id, name, members } }: { group: Group }) {
  const tasks = useApp().tasks.filter((t) => t.group?.id === id).length
  return (
    <Link href={url('/people/group', { id })} className="flex min-h-16 items-center gap-4 px-4 py-2 hover:bg-white/5">
      <Face text={initials(name)} />
      <span className="min-w-0 grow"><span className="block truncate">{name}</span><span className="block text-[15px] text-dim">{tr('Osoby {0}/{1} · Zadania: {2}', members.length, CREW, tasks)}</span></span>
      <Icon name="next" size={16} className="text-dim" />
    </Link>
  )
}

/** Zaproszenie do grupy. */
function GroupCall({ group: { id, name, by } }: { group: Group }) {
  const no = () => ask({ title: tr('Odrzucić zaproszenie do grupy „{0}”?', name), cancel: tr('Anuluj'), choices: [{ label: tr('Odrzuć'), kind: 'danger', run: () => leaveGroup(id) }] })
  return (
    <div className="px-4 py-3">
      <div className="flex items-center gap-4">
        <Face text={initials(name)} />
        <span className="min-w-0 grow"><span className="block truncate">{name}</span><span className="block text-[15px] text-dim">{tr('Grupa · {0}', by ?? tr('Ktoś'))}</span></span>
      </div>
      <div className="mt-3 flex gap-2">
        <Button main title={tr('Przyjmij')} className="grow" onClick={() => joinGroup(id)} />
        <Button title={tr('Odrzuć zaproszenie: {0}', name)} icon="close" iconOnly onClick={no} />
      </div>
    </div>
  )
}

/** Zaproszenie dostane, do przyjęcia, albo wysłane, które czeka na zgodę. */
function Invitation({ person }: { person: Person }) {
  const received = person.status === 'received'
  const yes = () => ask({ title: tr('Kim jest {0}?', person.name), text: tr('Druga połówka i rodzina zbierają serduszka za zadania.'), cancel: tr('Anuluj'), choices: (Object.keys(RELATIONS) as Relation[]).map((relation) => ({ label: RELATIONS[relation], run: () => accept(person.id, relation) })) })
  const no = () => ask({ title: received ? tr('Odrzucić zaproszenie od {0}?', person.name) : tr('Cofnąć zaproszenie dla {0}?', person.name), cancel: tr('Anuluj'), choices: [{ label: received ? tr('Odrzuć') : tr('Cofnij'), kind: 'danger', run: () => drop(person) }] })
  const link = <PersonLink person={person} text={received ? tr('Zaprasza Cię') : tr('Czeka na zgodę')} />
  const cross = <Button title={received ? tr('Odrzuć: {0}', person.name) : tr('Cofnij zaproszenie: {0}', person.name)} icon="close" iconOnly onClick={no} />
  if (!received) return <div className="flex min-h-16 items-center gap-3 pr-4">{link}{cross}</div>
  return <div><div className="flex min-h-16">{link}</div><div className="flex gap-2 px-4 pt-1 pb-3"><Button main title={tr('Przyjmij')} className="grow" onClick={yes} />{cross}</div></div>
}

/** Wiersz to pasek do przewijania: po lewej zlecenie, na środku osoba, po prawej usunięcie. Myszką nie da się tak przewijać, więc boki są tylko na dotyk. */
function PersonRow({ person }: { person: Person }) {
  const { tasks } = useApp()
  const { push } = useNav()
  const strip = useRef<HTMLDivElement>(null)
  const middle = () => { strip.current!.scrollLeft = 112 }
  useLayoutEffect(middle, [])
  const assign = () => push(url('/add', { doer: person.id }))
  const remove = () => {
    middle()
    const count = tasks.filter((t) => t.doer === person.id).length
    ask({ title: tr('Usunąć kontakt „{0}”?', person.name), text: count ? tr('Zlecone zadania też znikną ({0}).', count) : undefined, cancel: tr('Anuluj'), choices: [{ label: tr('Usuń'), kind: 'danger', run: () => drop(person) }] })
  }
  // Przezroczysty brzeg, bo przy ułamkowych pikselach kolor boków przebijał na krawędzi wiersza.
  const side = 'hidden pointer-coarse:flex w-28 shrink-0 border-x border-transparent bg-clip-padding snap-start flex-col items-center justify-center gap-0.5 text-[13px] font-semibold'
  return (
    <div ref={strip} className="flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain [scrollbar-width:none]">
      <button type="button" tabIndex={-1} aria-hidden onClick={assign} className={`${side} bg-pink text-onpink`}><Icon name="mappin" size={22} />{tr('Zleć zadanie')}</button>
      <div className="flex min-h-16 w-full shrink-0 snap-center items-center pr-1">
        <PersonLink person={person} text={person.relation === 'friend' ? RELATIONS.friend : `${RELATIONS[person.relation]} · ${bond(person.hearts).name}`}>
          {person.relation !== 'friend' && <span role="img" aria-label={tr('Serduszka: {0}', person.hearts)} className="flex items-center gap-1.5 font-semibold tabular-nums"><Icon name="heart" className="text-pink" />{person.hearts}</span>}
        </PersonLink>
        <button type="button" aria-label={tr('Opcje: {0}', person.name)} className="grid size-11 shrink-0 place-items-center rounded-full text-dim hover:bg-white/10"
          onClick={() => ask({ title: person.name, cancel: tr('Anuluj'), choices: [{ label: tr('Zleć zadanie'), kind: 'main', run: assign }, { label: tr('Usuń kontakt'), kind: 'danger', run: remove }] })}><Icon name="more" size={24} /></button>
      </div>
      <button type="button" tabIndex={-1} aria-hidden onClick={remove} className={`${side} bg-[#d9342b] text-white`}><Icon name="trash" size={22} />{tr('Usuń')}</button>
    </div>
  )
}
