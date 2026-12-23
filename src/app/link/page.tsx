import type { Metadata } from 'next'
import { LinkTask } from '../../LinkTask'

const title = 'Zadanie dla Ciebie', description = 'Otwórz, zobacz na mapie i odhacz. Bez zakładania konta.'
/** Taki podpis widać w wiadomości pod linkiem. Wyszukiwarki mają tej strony nie pokazywać. */
export const metadata: Metadata = { title: `${title} · Grand Favor`, description, robots: { index: false }, referrer: 'no-referrer', openGraph: { title, description, siteName: 'Grand Favor', locale: 'pl_PL', type: 'website' } }

export default function Page() {
  return <LinkTask />
}
