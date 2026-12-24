'use client'
import { useSearchParams } from 'next/navigation'
import { useState } from 'react'
import { tr } from '../../lang'
import { newId, removeShop, saveShop } from '../../logic'
import { taskUrl, useNav } from '../../nav'
import { ask, reticle, tell, update, useApp } from '../../store'
import { Button, Field, Section, Sheet, Toggle } from '../../ui'

/** Nowy sklep do listy zadania `id` albo zmiana sklepu `shop`. */
export default function ShopForm() {
  const params = useSearchParams()
  const { replace } = useNav()
  const id = params.get('id') ?? '', shopId = params.get('shop')
  const task = useApp().tasks.find((t) => t.id === id)
  const shop = task?.shops?.find((s) => s.id === shopId)
  const items = task?.items ?? []
  const [typed, setTyped] = useState(shop?.name)
  const name = typed ?? (params.get('name') ?? '').slice(0, 40) // nazwa z mapy, dopóki nie ma własnej
  const [chosen, setChosen] = useState(() => (shop ? items.filter((i) => i.shop === shop.id).map((i) => i.id) : []))
  const back = () => replace(taskUrl(id))
  const save = () => {
    if (!shop && !reticle.near?.()) return tell(tr('Przybliż mapę'), tr('Ustaw celownik na sklepie, żeby było wiadomo, gdzie jechać.'))
    const at = reticle.at?.() ?? shop?.at
    if (!at) return
    update((state) => saveShop(state, id, { id: shop?.id ?? newId(), name: name.trim(), at }, chosen))
    back()
  }
  const remove = () => shop && ask({ title: tr('Usunąć sklep „{0}”?', shop.name), text: tr('Rzeczy zostaną na liście.'), cancel: tr('Anuluj'), choices: [{ label: tr('Usuń'), kind: 'danger', run: () => { update((state) => removeShop(state, id, shop.id)); back() } }] })
  return (
    <Sheet title={tr('Sklep')} close={back} left={<Button title={tr('Anuluj')} icon="close" iconOnly onClick={back} />} right={<Button main title={tr('Zapisz')} disabled={!name.trim() || !task} onClick={save} />}>
      <Section footer={shop ? tr('Przesuń mapę, żeby zmienić miejsce sklepu.') : tr('Dotknij sklepu na mapie albo ustaw na nim celownik, a nazwa wpisze się sama.')}>
        <Field label={tr('Nazwa, np. Piekarnia')} value={name} maxLength={40} onChange={(event) => setTyped(event.target.value)} />
      </Section>
      {items.length > 0 && (
        <Section title={tr('Co tu kupić?')}>
          {items.map((item) => {
            const other = item.shop !== shopId && task?.shops?.find((s) => s.id === item.shop)?.name
            return <Toggle key={item.id} label={other ? tr('{0} (teraz: {1})', item.text, other) : item.text} on={chosen.includes(item.id)} onChange={(on) => setChosen((now) => (on ? [...now, item.id] : now.filter((i) => i !== item.id)))} />
          })}
        </Section>
      )}
      {shop && <Section><button type="button" onClick={remove} className="h-13 w-full px-4 text-left text-[#ff7a72] hover:bg-white/5">{tr('Usuń sklep')}</button></Section>}
    </Sheet>
  )
}
