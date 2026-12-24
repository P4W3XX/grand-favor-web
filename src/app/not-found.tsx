'use client'
import { tr } from '../lang'
import { useNav } from '../nav'
import { Button, Card, Empty } from '../ui'

/** Zły adres. Bez tego pliku Next wstawia własną stronę, której kolory psują całą apkę. */
export default function NotFound() {
  const { replace } = useNav()
  const home = () => replace('/')
  return <Card label={tr('Nie ma takiej strony')} close={home}><Empty icon="map" title={tr('Nie ma takiej strony')} text={tr('W adresie jest błąd albo strona zniknęła.')}><Button main title={tr('Pokaż mapę')} onClick={home} /></Empty></Card>
}
