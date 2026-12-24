'use client'
import { useState, type FormEvent } from 'react'
import { saveNick, signOut } from './cloud'
import { FacePicker } from './FacePicker'
import { tr } from './lang'
import { cleanNick, myInitials, profileOf, type Profile } from './logic'
import { setTour, useApp } from './store'
import { cx, Face, Field, Row, Section, START, STRIP } from './ui'

/** Nick, imię i nazwisko, wspólne z zakładaniem konta. */
export const ProfileFields = ({ profile, change }: { profile: Profile; change: (part: Partial<Profile>) => void }) => <>
  <Row><span aria-hidden className="text-dim">@</span><Field label={tr('nick')} name={tr('nick')} value={profile.nick} autoCapitalize="none" spellCheck={false} className="-ml-3 px-0.5" onChange={(event) => change({ nick: cleanNick(event.target.value) })} /></Row>
  <div className="grid grid-cols-2 divide-x divide-line">
    <Field label={tr('Imię')} name="given-name" value={profile.first} autoComplete="given-name" onChange={(event) => change({ first: event.target.value })} />
    <Field label={tr('Nazwisko')} name="family-name" value={profile.last} autoComplete="family-name" onChange={(event) => change({ last: event.target.value })} />
  </div>
</>

/** Po pierwszym wejściu przez Google brakuje tylko nicku, bo po nim znajdują się znajomi. */
export function FirstProfile() {
  const state = useApp()
  const [profile, setProfile] = useState(() => ({ ...profileOf(state), nick: '' }))
  const change = (part: Partial<Profile>) => setProfile((now) => ({ ...now, ...part }))
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string>()
  const send = async (event: FormEvent) => {
    event.preventDefault()
    setBusy(true)
    setProblem(undefined)
    const wrong = await saveNick(profile)
    setProblem(wrong)
    if (!wrong) setTour(true)
    setBusy(false)
  }
  return (
    <main aria-label={tr('Twój profil')} className={cx(START, 'mission max-h-[calc(100dvh-24px)] [--font-head:var(--font-gta)]')}>
      <form onSubmit={send} className="flex max-h-[inherit] flex-col">
        <header className="flex shrink-0 items-center gap-3 px-5 pt-6 pb-4">
          <Face text={profile.emoji || myInitials(profile)} size={52} />
          <h1 className="min-w-0 grow font-gta text-[31px] leading-none font-semibold tracking-[.02em] text-white uppercase">{tr('Wybierz nick')}</h1>
        </header>
        <div className="min-h-0 overflow-y-auto overscroll-contain px-5">
          <Section footer={tr('Po nicku znajdą Cię znajomi. Co najmniej 3 znaki.')}><ProfileFields profile={profile} change={change} /></Section>
          <FacePicker small profile={profile} onPick={(emoji) => change({ emoji })} />
        </div>
        <div className={cx(STRIP, 'grid shrink-0 gap-2')}>
          {problem && <p role="alert" className="text-[17px] text-[#ff9a93]">{problem}</p>}
          <button disabled={busy || profile.nick.length < 3} className="h-12 bg-pink text-[17px] font-semibold text-onpink transition hover:brightness-105 active:scale-[.97]">{busy ? tr('Chwila…') : tr('Zaczynamy')}</button>
          <button type="button" onClick={signOut} className="h-10 text-[15px] text-dim hover:text-text">{tr('Wyloguj się')}</button>
        </div>
      </form>
    </main>
  )
}
