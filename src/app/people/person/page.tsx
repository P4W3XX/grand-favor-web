'use client'
import { useSearchParams } from 'next/navigation'
import { useState, type FormEvent } from 'react'
import { accountName, bond, renamePerson, setRelation, type Person } from '../../../logic'
import { useNav } from '../../../nav'
import { update, useApp } from '../../../store'
import { Button, Empty, Face, Field, Icon, Page, personInitials, RelationPicker, Row, Section } from '../../../ui'

/** Profil kogoś z listy. Danych z jego konta nie da się zmienić, tylko własną nazwę. */
export default function PersonProfile() {
  const id = useSearchParams().get('id')
  const person = useApp().people.find((p) => p.id === id)
  const { replace } = useNav()
  const back = () => replace('/people')
  return (
    <Page title="Profil" back={back}>
      {person ? <Details key={person.id} person={person} /> : <Empty icon="people" title="Nie ma tej osoby" text="Nie ma jej już na Twojej liście."><Button title="Pokaż znajomych" onClick={back} /></Empty>}
    </Page>
  )
}

function Details({ person }: { person: Person }) {
  const own = person.user && person.name === accountName(person) ? '' : person.name
  const [name, setName] = useState(own)
  const ready = name.trim() !== own && (!!name.trim() || !!person.user)
  const save = (event: FormEvent) => {
    event.preventDefault()
    if (!ready) return // Enter działa też przy wyłączonym przycisku
    setName(name.trim())
    update((state) => renamePerson(state, person.id, name))
  }
  return (
    <>
      <div className="mb-6 flex flex-col items-center gap-3 text-center">
        <Face text={person.emoji ?? personInitials(person)} size={108} />
        <h2 className="max-w-full font-head text-[44px] leading-none break-words">{person.name}</h2>
      </div>
      {person.relation !== 'friend' && !person.status && <Bond hearts={person.hearts} />}
      {person.user && <Section title="Konto">
        {person.real && <Row><span className="shrink-0 text-dim">Imię i nazwisko</span><span className="min-w-0 grow py-2 text-right break-words">{person.real}</span></Row>}
        {person.nick && <Row><span className="shrink-0 text-dim">Nick</span><span className="min-w-0 grow truncate text-right">@{person.nick}</span></Row>}
      </Section>}
      <form onSubmit={save}>
        <Section title="Twoja nazwa" footer={person.user ? 'Tak ta osoba nazywa się u Ciebie. Ona tego nie zobaczy. Puste pole przywraca nazwę z konta.' : 'Ta osoba nie ma konta, więc nazywa się tak, jak ją zapiszesz.'}>
          <Field label={person.user ? 'np. Mama' : 'Imię, np. Mama'} aria-label="Twoja nazwa" value={name} maxLength={30} onChange={(event) => setName(event.target.value)} />
        </Section>
        <button disabled={!ready} className="h-12 w-full rounded-(--corner,9999px) bg-pink font-semibold text-onpink hover:brightness-105">Zapisz</button>
      </form>
      {/* przy zaproszeniu pyta o to przycisk „Przyjmij” */}
      {person.status !== 'received' && <div className="mt-5"><RelationPicker value={person.relation} onPick={(relation) => update((state) => setRelation(state, person.id, relation))} /></div>}
    </>
  )
}

/** Poziom relacji z paskiem jak w GTA 6. Rośnie od serduszek. */
function Bond({ hearts }: { hearts: number }) {
  const { level, name, next, fill } = bond(hearts)
  return (
    <Section title="Relacja" footer={next ? `Do poziomu „${next.name}” brakuje serduszek: ${next.left}. Dostajesz je za zadania, które ta osoba doceni.` : 'To najwyższy poziom.'}>
      <div className="px-4 py-4">
        <p className="flex items-center gap-2">
          <span className="grow font-head text-[26px] leading-none">{name}</span>
          <span role="img" aria-label={`Serduszka: ${hearts}`} className="flex items-center gap-1.5 font-semibold tabular-nums"><Icon name="heart" className="text-pink" />{hearts}</span>
        </p>
        <div role="img" aria-label={`Poziom ${level} z ${fill.length}`} className="mt-3 flex gap-1.5">
          {fill.map((part, n) => <span key={n} className="h-3 grow basis-0 overflow-hidden bg-white/15"><span className="block h-full bg-pink transition-[width]" style={{ width: `${part * 100}%` }} /></span>)}
        </div>
      </div>
    </Section>
  )
}
