'use client'
import Link from 'next/link'
import { useState, type FormEvent } from 'react'
import { FacePicker } from '../../../FacePicker'
import { cleanNick, fullName, profileOf } from '../../../logic'
import { account, cloud, deleteAccount, saveNick, signOut } from '../../../cloud'
import { useNav } from '../../../nav'
import { ask, maps, saveMaps, saveProfile, setTour, useApp, type Maps } from '../../../store'
import { Face, Field, Icon, MAPS, myBadge, Page, Row, Section, Select } from '../../../ui'

/** Własny profil. Zapisuje się sam przy każdej zmianie, a nick przyciskiem, bo może być zajęty. */
export default function Account() {
  const state = useApp()
  const { replace } = useNav()
  const profile = profileOf(state)
  const me = account.use()
  const [draft, setDraft] = useState<string>() // wpisany, ale jeszcze niezapisany nick
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string>()
  const nick = draft ?? profile.nick
  const ready = nick !== profile.nick && nick.length >= 3 && !busy
  const send = async (event: FormEvent) => {
    event.preventDefault()
    if (!ready) return // Enter działa też przy wyłączonym przycisku
    setBusy(true)
    const wrong = cloud ? await saveNick({ nick }) : saveProfile({ nick })
    setBusy(false)
    if (wrong) setProblem(wrong)
    else setDraft(undefined)
  }
  const leave = () => ask({ title: 'Usunąć konto?', text: 'Znikną Twoje zadania, znajomi i profil. Tego nie da się cofnąć.', cancel: 'Anuluj', choices: [{ label: 'Usuń konto', kind: 'danger', run: () => { deleteAccount() } }] })
  return (
    <Page title="Profil" back={() => replace('/people')}>
      <div className="mb-6 flex flex-col items-center gap-3 text-center">
        <Face text={myBadge(state)} size={108} />
        <h2 className="font-head text-[44px] leading-none break-words">{fullName(profile) || 'Twój profil'}</h2>
      </div>
      <form onSubmit={send}>
        <Section title="Nick" footer="Od 3 do 20 znaków. Każdy nick może mieć tylko jedna osoba, bo po nim znajdują się znajomi.">
          <Row className="pr-1.5"><span aria-hidden className="text-dim">@</span><Field label="nick" value={nick} autoCapitalize="none" spellCheck={false} readOnly={busy} aria-invalid={!!problem} className="-ml-3 px-0.5"
            onChange={(event) => { setDraft(cleanNick(event.target.value)); setProblem(undefined) }} />
            <button disabled={!ready} className="h-10 shrink-0 bg-pink px-4 text-[15px] font-semibold text-onpink hover:brightness-105">{busy ? 'Chwila…' : 'Zapisz'}</button></Row>
          {problem && <p role="alert" className="px-4 py-3 text-[#ff9a93]">{problem}</p>}
        </Section>
      </form>
      <Section title="Imię i nazwisko" footer={cloud ? 'Zapisują się same.' : 'Zapisują się same i zostają w tej przeglądarce.'}>
        <Field label="Imię" value={profile.first} autoComplete="given-name" onChange={(event) => saveProfile({ first: event.target.value })} />
        <Field label="Nazwisko" value={profile.last} autoComplete="family-name" onChange={(event) => saveProfile({ last: event.target.value })} />
      </Section>
      <FacePicker profile={profile} onPick={(emoji) => saveProfile({ emoji })} />
      <Section title="Trasy" footer="Zapisuje się na tym urządzeniu.">
        <Select label="Otwieraj w" value={maps.use()} options={[['', 'Zapytaj'], ...Object.entries(MAPS)]} onChange={(value) => saveMaps(value as Maps | '')} />
      </Section>
      <Section title="Twórca">
        <a href="https://github.com/P4W3XX" target="_blank" rel="noreferrer" className="flex min-h-15 items-center gap-3 px-4 py-2 hover:bg-white/5">
          <Icon name="github" size={26} className="text-pink" />
          <span className="min-w-0 grow">Paweł Sarzyński<span className="block text-[15px] text-dim">github.com/P4W3XX</span></span>
          <Icon name="next" size={14} className="text-dim" />
        </a>
      </Section>
      <Section>
        <button type="button" onClick={() => setTour(true)} className="flex min-h-13 w-full items-center gap-3 px-4 text-left hover:bg-white/5"><Icon name="map" className="text-pink" />Jak działa apka</button>
        <Link href="/privacy" className="flex min-h-13 items-center gap-3 px-4 hover:bg-white/5"><Icon name="privacy" className="text-pink" />Prywatność</Link>
      </Section>
      {me && <Section title="Konto">
        <Row><span className="min-w-0 truncate text-dim">{me.email}</span></Row>
        <button type="button" onClick={signOut} className="flex min-h-13 w-full items-center px-4 text-left hover:bg-white/5">Wyloguj się</button>
        <button type="button" onClick={leave} className="flex min-h-13 w-full items-center px-4 text-left text-[#ff7a72] hover:bg-white/5">Usuń konto</button>
      </Section>}
    </Page>
  )
}
