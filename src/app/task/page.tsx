'use client'
import { useSearchParams } from 'next/navigation'
import { useEffect, useState } from 'react'
import { cloud, openTask, shareLink } from '../../cloud'
import { tr } from '../../lang'
import { addProgress, count, distance, editItems, inShop, parseItems, taskMessage, type Item, type Shop, type State, type Task } from '../../logic'
import { editUrl, url, useNav } from '../../nav'
import { ask, tell, update, useApp } from '../../store'
import { Check, Fact, Fan, HEAD, Head, List, Progress, ShopPart } from '../../TaskParts'
import { Button, Card, cx, Empty, Icon, RouteLink, taskBadge, useTaskActions } from '../../ui'

async function send(text: string) {
  try {
    if (navigator.share) return await navigator.share({ text })
    await navigator.clipboard.writeText(text)
    tell(tr('Skopiowano zadanie'), tr('Wklej je w wiadomości do tej osoby.'))
  } catch (error) {
    const { name } = error as Error
    if (name === 'AbortError') return // ktoś zamknął okno wysyłania
    // Przeglądarka pozwala wysyłać i kopiować tylko zaraz po dotknięciu, a robienie linku mogło trwać za długo.
    if (name === 'NotAllowedError') ask({ title: tr('Zadanie jest gotowe do wysłania'), cancel: tr('Anuluj'), choices: [{ label: tr('Wyślij'), kind: 'main', run: () => send(text) }] })
    else tell(tr('Nie udało się wysłać'), tr('Spróbuj jeszcze raz.'))
  }
}
/** Z serwerem wysyła link do zadania, a bez niego samą treść. */
async function sendTask(state: State, task: Task) {
  if (!cloud) return send(taskMessage(state, task))
  try {
    await send(`${task.title}\n${await shareLink(task.id)}`)
  } catch {
    ask({ title: tr('Nie udało się zrobić linku'), text: tr('Możesz wysłać samą treść zadania.'), cancel: tr('Anuluj'), choices: [{ label: tr('Wyślij treść'), kind: 'main', run: () => send(taskMessage(state, task)) }] })
  }
}

export default function TaskSheet() {
  const params = useSearchParams()
  const id = params.get('id'), shop = params.get('shop')
  const state = useApp()
  const { back, push, replace } = useNav()
  // Wykonane zadanie znika z listy od razu, a panel jeszcze się zamyka, więc pokazuje ostatnie znane.
  const current = state.tasks.find((t) => t.id === id)
  const [task, setTask] = useState(current)
  if (current && current !== task) setTask(current)
  // Gdy zadanie znikło, bo ktoś inny je zrobił albo usunął, panel sam się nie zamknie.
  const gone = !current
  useEffect(() => {
    const timer = gone ? setTimeout(() => setTask(undefined), 500) : undefined
    return () => clearTimeout(timer)
  }, [gone])
  const fresh = current?.fresh && current.id
  useEffect(() => { if (fresh) openTask(fresh) }, [fresh])
  const actions = useTaskActions(task)
  if (!task) return <Card label={tr('Zadanie')} close={back}><Empty icon="done" title={tr('Nie ma tego zadania')} text={tr('Jest już zrobione, usunięte albo dodane w innej przeglądarce.')}><Button title={tr('Pokaż mapę')} onClick={() => push('/')} /></Empty></Card>
  const fan = state.people.find((p) => p.id === task.fan), doer = state.people.find((p) => p.id === task.doer), from = state.people.find((p) => p.id === task.from)
  return (
    <Card label={task.title} wide={(task.at ? 1 : 0) + (task.shops?.length ?? 0) > 1} close={back} head={<Head sign={taskBadge(task, state).text} group={!!task.group} title={task.title} close={back} />} foot={<>
      {task.items?.some((i) => !i.done) ? <Button main disabled title={tr('Zrobione {0}', count(task.items))} className="grow px-1! whitespace-nowrap max-[359px]:text-[13px]" /> : <Button main title={tr('Zrobione')} icon="check" className="grow" onClick={actions.finish} />}
      {task.at && <RouteLink title={tr('Wyznacz cel')} icon="route" iconOnly at={task.at} />}
      {!task.from && <Button title={tr('Edytuj zadanie')} icon="edit" iconOnly onClick={() => replace(editUrl(task))} />}
      <Button title={task.from ? tr('Odrzuć zadanie') : tr('Usuń zadanie')} icon="trash" iconOnly onClick={actions.remove} />
    </>}>
      {fan && <Fan name={fan.name} />}
      {task.text && <p className="break-words whitespace-pre-line">{task.text}</p>}
      {doer && !doer.user && <Button title={`${cloud ? tr('Wyślij link') : tr('Wyślij')}: ${doer.name}`} icon="send" onClick={() => sendTask(state, task)} />}
      {(task.big || doer || from || task.group) && (
        <dl>
          {task.big && <Fact name={tr('Priorytet')}>{tr('Duży')}</Fact>}
          {task.group && <Fact name={tr('Grupa')}>{task.group.name}</Fact>}
          {task.by && <Fact name={tr('Kto dodał')}>{task.by}</Fact>}
          {from && <Fact name={tr('Zleca')}>{from.name}</Fact>}
          {doer && <Fact name={tr('Kto robi')}>{doer.name}</Fact>}
        </dl>
      )}
      {task.goal && <Progress goal={task.goal} add={(by) => update((state) => addProgress(state, task.id, by))} />}
      {(task.items || task.shops) && <Checklist task={task} focus={task.shops?.find((s) => s.id === shop)?.id} />}
    </Card>
  )
}

function Checklist({ task, focus }: { task: Task; focus?: string }) {
  const { me } = useApp()
  const { replace } = useNav()
  const items = task.items ?? [], shops = task.shops ?? []
  const loose = items.filter((i) => !shops.some((shop) => shop.id === i.shop))
  const edit = (change: (items: Item[]) => Item[]) => update((state) => editItems(state, task.id, change))
  const set = (item: Item, change: Partial<Item>) => edit((now) => now.map((i) => (i.id === item.id ? { ...i, ...change } : i)))
  const add = (more: Item[]) => edit((now) => [...now, ...more])
  const openShop = (shop?: Shop) => replace(url('/shop', { id: task.id, shop: shop?.id }))
  const options = (item: Item) => ask({
    title: item.text, cancel: tr('Anuluj'), choices: [
      ...shops.filter((shop) => shop.id !== item.shop).map((shop) => ({ label: tr('Kup w: {0}', shop.name), run: () => set(item, { shop: shop.id }) })),
      ...(loose.includes(item) ? [] : [{ label: tr('Kup gdziekolwiek'), run: () => set(item, { shop: undefined }) }]),
      { label: tr('Usuń z listy'), kind: 'danger', run: () => edit((now) => now.filter((i) => i.id !== item.id)) },
    ],
  })
  const row = (item: Item) => (
    <Check key={item.id} item={item} onChange={() => set(item, { done: !item.done })}>
      <button type="button" aria-label={tr('Zmień sklep albo usuń: {0}', item.text)} onClick={() => options(item)} className="grid size-11 shrink-0 place-items-center text-dim hover:bg-white/10"><Icon name="more" size={22} /></button>
    </Check>
  )
  return (
    <>
      {shops.map((shop) => {
        const here = inShop(items, shop.id)
        return (
          <ShopPart key={`${shop.id} ${focus}`} shop={shop} items={here} focus={focus} far={distance(me, shop.at)} edit={() => openShop(shop)}>
            {here.map(row)}
            <AddRow label={tr('Dopisz: {0}', shop.name)} add={(more) => add(more.map((item) => ({ ...item, shop: shop.id })))} />
          </ShopPart>
        )
      })}
      <List>
        {shops.length > 0 && <h2 className={cx(HEAD, 'px-3 py-2 text-xl')}>{tr('Gdziekolwiek')}</h2>}
        {loose.map(row)}
        <AddRow label={tr('Dopisz do listy')} add={add} />
      </List>
      <Button title={tr('Dodaj sklep')} icon="cart.fill" onClick={() => openShop()} />
    </>
  )
}

/** Pole na końcu listy. Można też wkleić gotową, każda linijka to osobna rzecz. */
function AddRow({ label, add }: { label: string; add: (items: Item[]) => void }) {
  const [draft, setDraft] = useState('')
  const save = (text: string) => { const more = parseItems(text); setDraft(''); if (more.length) add(more) }
  return (
    <div className="flex items-center gap-3 px-3">
      <Icon name="plus" size={26} className="text-dim" />
      <input value={draft} onChange={(event) => setDraft(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter' && !event.nativeEvent.isComposing) save(draft) }} onBlur={() => save(draft)}
        onPaste={(event) => { const pasted = event.clipboardData.getData('text'); if (pasted.trim().includes('\n')) { event.preventDefault(); save(`${draft} ${pasted}`) } }}
        aria-label={label} placeholder={tr('Dopisz')} autoComplete="off" enterKeyHint="next" className="h-12 min-w-0 grow bg-transparent" />
    </div>
  )
}
