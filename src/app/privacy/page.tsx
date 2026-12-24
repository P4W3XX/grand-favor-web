'use client'
import { cloud } from '../../cloud'
import { tr } from '../../lang'
import { useNav } from '../../nav'
import { PRIVACY, PRIVACY_DATE } from '../../privacy'
import { signedIn } from '../../store'
import { Page } from '../../ui'

export default function Privacy() {
  const { replace } = useNav()
  const signed = signedIn.use()
  return (
    <Page title={tr('Prywatność')} back={() => replace(signed || !cloud ? '/people/account' : '/login')}>
      <div className="px-2">
        {PRIVACY.map(([title, text]) => <section key={title} className="mb-5"><h2 className="font-semibold">{title}</h2><p className="text-dim">{text}</p></section>)}
        <p className="text-[15px] text-dim">{tr('Obowiązuje od')} {PRIVACY_DATE}</p>
      </div>
    </Page>
  )
}
