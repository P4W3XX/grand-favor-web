'use client'
import { useState, type KeyboardEvent } from 'react'
import { account, invite } from '../../cloud'
import { cleanNick, newId, type Relation } from '../../logic'
import { useNav } from '../../nav'
import { tell, update, useApp } from '../../store'
import { Button, Field, RelationPicker, Row, Section, Sheet } from '../../ui'

export default function AddPerson() {
  const { back } = useNav()
  const { people } = useApp()
  const [name, setName] = useState('')
  const me = account.use()
  const [wantsNick, setWantsNick] = useState(true)
  const byNick = !!me && wantsNick
  const [nick, setNick] = useState('')
  const [busy, setBusy] = useState(false)
  const [relation, setRelation] = useState<Relation>('friend')
  const add = () => {
    update((state) => ({ ...state, people: [...state.people, { id: newId(), name: name.trim(), relation, hearts: 0 }] }))
    back()
  }
  const send = async () => {
    const waiting = people.some((p) => p.nick === nick && p.status === 'received') // wtedy baza od razu przyjmuje tamto zaproszenie
    setBusy(true)
    const problem = await invite(nick, relation)
    setBusy(false)
    if (problem) return tell('Nie udało się zaprosić', problem)
    back()
    if (waiting) tell('Jesteście znajomymi', `Zaproszenie od @${nick} już tu czekało, więc od razu możecie zlecać sobie zadania.`)
    else tell('Zaproszenie wysłane', `Gdy @${nick} je przyjmie, zlecisz tej osobie zadanie.`)
  }
  const ready = !busy && (byNick ? nick.length >= 3 : !!name.trim()), run = byNick ? send : add
  const key = (event: KeyboardEvent) => { if (event.key === 'Enter' && !event.nativeEvent.isComposing && ready) run() }
  return (
    <Sheet title="Nowa osoba" close={back} left={<Button title="Anuluj" icon="close" iconOnly onClick={back} />} right={<Button main title={byNick ? 'Zaproś' : 'Dodaj'} disabled={!ready} onClick={run} />}>
      {byNick ? <Section footer="Ta osoba musi się zgodzić. Potem zadania pojawiają się u niej od razu.">
        <Row><span aria-hidden className="text-dim">@</span><Field autoFocus label="nick" value={nick} enterKeyHint="send" onKeyDown={key} autoCapitalize="none" spellCheck={false} className="-ml-3 px-0.5" onChange={(event) => setNick(cleanNick(event.target.value))} /></Row>
      </Section> : <Section footer={me ? 'Ta osoba nie potrzebuje konta. Wyślesz jej link, w którym zobaczy i odhaczy tylko swoje zadanie.' : 'Ta osoba nie potrzebuje konta. Zadanie wyślesz jej zwykłą wiadomością.'}>
        <Field autoFocus label="Imię, np. Mama" value={name} maxLength={30} enterKeyHint="go" onKeyDown={key} onChange={(event) => setName(event.target.value)} />
      </Section>}
      {me && <button type="button" onClick={() => setWantsNick(!wantsNick)} className="-mt-4 mb-3 h-11 px-1 text-[15px] font-semibold text-pink hover:brightness-110">{byNick ? 'Nie ma konta? Dodaj samo imię' : 'Ma konto? Zaproś po nicku'}</button>}
      <RelationPicker value={relation} onPick={setRelation} />
    </Sheet>
  )
}
