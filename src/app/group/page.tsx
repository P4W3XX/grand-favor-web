'use client'
import { useSearchParams } from 'next/navigation'
import { useState } from 'react'
import { saveGroup } from '../../cloud'
import { tr } from '../../lang'
import { CREW } from '../../logic'
import { useNav } from '../../nav'
import { tell, useApp } from '../../store'
import { Button, Field, Section, Sheet, Toggle } from '../../ui'

/** Nowa grupa albo zmiana nazwy i zapraszanie do grupy `id`. */
export default function GroupForm() {
  const id = useSearchParams().get('id')
  const { people, groups } = useApp()
  const { back } = useNav()
  const group = groups?.find((g) => g.id === id)
  const [name, setName] = useState(group?.name ?? '')
  const [chosen, setChosen] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const friends = people.filter((p) => p.user && !p.status && !group?.members.some((m) => m.user === p.user))
  const left = CREW - (group?.members.length ?? 1) - chosen.length
  const save = async () => {
    setBusy(true)
    const problem = await saveGroup(id, name.trim(), chosen)
    setBusy(false)
    if (problem) return tell(tr('Nie udało się zapisać grupy'), problem)
    back()
    if (chosen.length) tell(tr('Zaproszenia wysłane'), tr('Kto przyjmie zaproszenie, zobaczy wspólne zadania i doda własne.'))
  }
  return (
    <Sheet title={id ? tr('Edytuj grupę') : tr('Nowa grupa')} close={back} left={<Button title={tr('Anuluj')} icon="close" iconOnly onClick={back} />} right={<Button main title={id ? tr('Zapisz') : tr('Utwórz')} disabled={busy || !name.trim()} onClick={save} />}>
      <Section>
        <Field autoFocus={!id} label={tr('Nazwa, np. Domownicy')} value={name} maxLength={30} onChange={(event) => setName(event.target.value)} />
      </Section>
      <Section title={tr('Kogo zaprosić?')} footer={!friends.length ? tr('Zaprosić można tylko znajomych, którzy mają konto. Wszyscy tacy już tu są albo trzeba ich najpierw dodać do znajomych.') : left > 0 ? tr('Wolne miejsca: {0}. W grupie może być do {1} osób razem z Tobą.', left, CREW) : tr('Grupa jest pełna. Mieści {0} osób razem z Tobą.', CREW)}>
        {friends.map((p) => <Toggle key={p.id} label={p.name} on={chosen.includes(p.id)} disabled={left <= 0 && !chosen.includes(p.id)} onChange={(on) => setChosen((now) => (on ? [...now, p.id] : now.filter((x) => x !== p.id)))} />)}
      </Section>
    </Sheet>
  )
}
