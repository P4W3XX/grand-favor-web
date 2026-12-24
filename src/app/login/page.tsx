'use client'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { useEffect, useState, type FormEvent } from 'react'
import { account, cloud, googleSignIn, signIn, signUp } from '../../cloud'
import { FacePicker } from '../../FacePicker'
import { ProfileFields } from '../../FirstProfile'
import { tr } from '../../lang'
import { myInitials, profileOf, type Profile } from '../../logic'
import { useNav } from '../../nav'
import { useApp } from '../../store'
import { Button, cx, Face, Field, Section, START, STRIP } from '../../ui'

/** Nowe konto albo logowanie. */
export default function Login() {
  const state = useApp()
  const { replace } = useNav()
  const me = account.use()
  const params = useSearchParams()
  const [isNew, setNew] = useState(params.get('new') !== 'no')
  const [profile, setProfile] = useState(() => profileOf(state)) // z danych wpisanych jeszcze bez konta
  const { nick } = profile
  const change = (part: Partial<Profile>) => setProfile((now) => ({ ...now, ...part }))
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<string>()
  useEffect(() => { if (me || !cloud) replace('/') }, [me, replace])
  // „Wstecz” ze strony Google oddaje tę stronę tak, jak stała, czyli z wyłączonymi przyciskami.
  useEffect(() => {
    const back = () => setBusy(false)
    window.addEventListener('pageshow', back)
    return () => window.removeEventListener('pageshow', back)
  }, [])

  const send = async (event: FormEvent) => {
    event.preventDefault()
    setBusy(true)
    setProblem(undefined)
    setProblem(await (isNew ? signUp(email.trim(), password, profile) : signIn(email.trim(), password)))
    setBusy(false)
  }
  const google = async () => {
    setBusy(true)
    setProblem(undefined)
    const wrong = await googleSignIn()
    if (!wrong) return // strona właśnie przechodzi do Google
    setProblem(wrong)
    setBusy(false)
  }
  const moving = state.tasks.length + state.people.length > 0 && tr('Zadania i osoby z tej przeglądarki przejdą na konto.')
  const ready = email.includes('@') && (isNew ? nick.length >= 3 && password.length >= 8 : !!password)
  return (
    <main aria-label={isNew ? tr('Nowe konto') : tr('Logowanie')} className={cx(START, 'mission max-h-[calc(100dvh-24px)] [--font-head:var(--font-gta)]')}>
      <form onSubmit={send} className="flex max-h-[inherit] flex-col">
        <header className="flex shrink-0 items-center gap-3 px-5 pt-6 pb-4">
          <Face text={isNew ? profile.emoji || myInitials(profile) : 'GF'} size={52} />
          <h1 className="min-w-0 grow font-gta text-[31px] leading-none font-semibold tracking-[.02em] text-white uppercase">{isNew ? tr('Nowe konto') : tr('Zaloguj się')}</h1>
          <Button title={tr('Wróć')} icon="close" iconOnly onClick={() => replace('/')} />
        </header>
        <div className="min-h-0 overflow-y-auto overscroll-contain px-5">
          <button type="button" onClick={google} disabled={busy} className="flex h-12 w-full items-center justify-center gap-3 bg-white text-[17px] font-semibold text-[#1f1f1f] transition hover:brightness-95 active:scale-[.97]"><GoogleLogo />{tr('Kontynuuj z Google')}</button>
          <p className="py-2.5 text-center text-[15px] text-dim">{tr('albo e-mail i hasło')}</p>
          <Section>
            <div role="radiogroup" aria-label={tr('Nowe konto czy logowanie')} className="flex gap-1 p-1.5">
              {[true, false].map((value) => (
                <label key={String(value)} className={cx('grid h-10 grow basis-0 cursor-pointer place-items-center text-[15px] font-semibold has-focus-visible:outline-2 has-focus-visible:outline-pink', isNew === value ? 'bg-pink text-onpink' : 'hover:bg-white/5')}>
                  <input type="radio" name="isNew" checked={isNew === value} onChange={() => { setNew(value); setProblem(undefined) }} className="sr-only" />{value ? tr('Nowe konto') : tr('Mam już konto')}
                </label>
              ))}
            </div>
          </Section>
          <Section footer={[isNew && tr('Po nicku znajdą Cię znajomi. Hasło: co najmniej 8 znaków.'), moving].filter(Boolean).join(' ') || undefined}>
            {isNew && <ProfileFields profile={profile} change={change} />}
            <Field label={tr('E-mail')} type="email" name="email" value={email} autoComplete="username" autoCapitalize="none" maxLength={200} onChange={(event) => setEmail(event.target.value)} />
            <Field label={tr('Hasło')} type="password" name="password" value={password} autoComplete={isNew ? 'new-password' : 'current-password'} maxLength={72} onChange={(event) => setPassword(event.target.value)} />
          </Section>
          {isNew && <FacePicker small profile={profile} onPick={(emoji) => change({ emoji })} />}
        </div>
        <div className={cx(STRIP, 'shrink-0')}>
          {problem && <p role="alert" className="mb-3 text-[17px] text-[#ff9a93]">{problem}</p>}
          <button disabled={busy || !ready} className="h-12 w-full bg-pink text-[17px] font-semibold text-onpink transition hover:brightness-105 active:scale-[.97]">{busy ? tr('Chwila…') : isNew ? tr('Załóż konto') : tr('Zaloguj się')}</button>
          <Link href="/privacy" className="-mb-2 grid h-11 place-items-center text-[15px] text-dim hover:text-text">{tr('Prywatność')}</Link>
        </div>
      </form>
    </main>
  )
}

/** Google wymaga swojego znaku w oryginalnych kolorach. */
const GoogleLogo = () => (
  <svg aria-hidden viewBox="0 0 48 48" width={20} height={20} className="shrink-0">
    <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
    <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
    <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
    <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
  </svg>
)
