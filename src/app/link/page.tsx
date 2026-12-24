import type { Metadata } from 'next'
import { LinkTask } from '../../LinkTask'

/** Taki podpis widać w wiadomości pod linkiem, w języku osoby, która go wysyła. Wyszukiwarki mają tej strony nie pokazywać. */
export async function generateMetadata({ searchParams }: PageProps<'/link'>): Promise<Metadata> {
  const pl = (await searchParams).l === 'pl'
  const title = pl ? 'Zadanie dla Ciebie' : 'A task for you'
  const description = pl ? 'Otwórz, zobacz na mapie i odhacz. Bez zakładania konta.' : 'Open it, see it on the map and check it off. No account needed.'
  return { title: `${title} · Grand Favor`, description, robots: { index: false }, referrer: 'no-referrer', openGraph: { title, description, siteName: 'Grand Favor', locale: pl ? 'pl_PL' : 'en_US', type: 'website' } }
}

export default function Page() {
  return <LinkTask />
}
