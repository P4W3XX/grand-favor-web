'use client'
import { useSearchParams } from 'next/navigation'
import { useEffect, useState } from 'react'
import { cloud, openTask, shareLink } from '../../cloud'
import { addProgress, count, distance, editItems, parseItems, taskMessage, type Item, type Shop, type State, type Task } from '../../logic'
import { editUrl, url, useNav } from '../../nav'
import { ask, tell, update, useApp } from '../../store'
import { Check, Fact, Fan, HEAD, Progress } from '../../TaskParts'
import { Button, Card, cx, Empty, Icon, RouteLink, Sign, taskBadge, useTaskActions } from '../../ui'

async function send(text: string) {
  try {
    if (navigator.share) return await navigator.share({ text })
    await navigator.clipboard.writeText(text)
    tell('Skopiowano zadanie', 'Wklej je w wiadomości do tej osoby.')
  } catch (error) {
    const { name } = error as Error
    if (name === 'AbortError') return // ktoś zamknął okno wysyłania
    // Przeglądarka pozwala wysyłać i kopiować tylko zaraz po dotknięciu, a robienie linku mogło trwać za długo.
    if (name === 'NotAllowedError') ask({ title: 'Zadanie jest gotowe do wysłania', cancel: 'Anuluj', choices: [{ label: 'Wyślij', kind: 'main', run: () => send(text) }] })
    else tell('Nie udało się wysłać', 'Spróbuj jeszcze raz.')
  }
}
/** Z serwerem wysyła link do zadania, a bez niego samą treść. */
async function sendTask(state: State, task: Task) {
  if (!cloud) return send(taskMessage(state, task))
  try {
    await send(`${task.title}\n${await shareLink(task.id)}`)
  } catch {
    ask({ title: 'Nie udało się zrobić linku', text: 'Możesz wysłać samą treść zadania.', cancel: 'Anuluj', choices: [{ label: 'Wyślij treść', kind: 'main', run: () => send(taskMessage(state, task)) }] })
  }
}

export default function TaskSheet() {
  const id = useSearchParams().get('id')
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
  if (!task) return <Card label="Zadanie" close={back}><Empty icon="done" title="Nie ma tego zadania" text="Jest już zrobione, usunięte albo dodane w innej przeglądarce."><Button title="Pokaż mapę" onClick={() => push('/')} /></Empty></Card>
  const fan = state.people.find((p) => p.id === task.fan), doer = state.people.find((p) => p.id === task.doer), from = state.people.find((p) => p.id === task.from)
  return (
    <Card label={task.title} wide={(task.at ? 1 : 0) + (task.shops?.length ?? 0) > 1} close={back}>
      <header className="flex items-center gap-3">
        <span aria-hidden className={cx(HEAD, 'grid size-13 shrink-0 place-items-center border border-[#f9b3cd] bg-[#c65583] text-[28px] leading-none text-white')}><Sign text={taskBadge(task, state).text} className="size-full" /></span>
        <h1 className={cx(HEAD, 'min-w-0 grow text-[31px] leading-none break-words text-white')}>{task.title}</h1>
        <button type="button" aria-label="Zamknij" title="Zamknij" onClick={back} className="-mt-3 -mr-3 grid size-11 shrink-0 place-items-center self-start text-white/60 hover:text-white"><Icon name="close" size={18} /></button>
      </header>
      {fan && <Fan name={fan.name} />}
      {task.text && <p className="break-words whitespace-pre-line">{task.text}</p>}
      {doer && !doer.user && <Button title={`${cloud ? 'Wyślij link' : 'Wyślij'}: ${doer.name}`} icon="send" onClick={() => sendTask(state, task)} />}
      {(task.big || doer || from) && (
        <dl>
          {task.big && <Fact name="Priorytet">Duży</Fact>}
          {from && <Fact name="Zleca">{from.name}</Fact>}
          {doer && <Fact name="Kto robi">{doer.name}</Fact>}
        </dl>
      )}
      {task.goal && <Progress goal={task.goal} add={(by) => update((state) => addProgress(state, task.id, by))} />}
      {(task.items || task.shops) && <Checklist task={task} />}
      <div className="sticky -bottom-5 -mx-5 mt-1 -mb-5 flex gap-2 border-t border-white/15 bg-[#232331] px-5 py-4">
        {task.items?.some((i) => !i.done) ? <Button main disabled title={`Zrobione ${count(task.items)}`} className="grow" /> : <Button main title="Zrobione" icon="check" className="grow" onClick={actions.finish} />}
        {task.at && <RouteLink title="Wyznacz cel" icon="route" iconOnly at={task.at} />}
        {!task.from && <Button title="Edytuj zadanie" icon="edit" iconOnly onClick={() => replace(editUrl(task))} />}
        <Button title={task.from ? 'Odrzuć zadanie' : 'Usuń zadanie'} icon="trash" iconOnly onClick={actions.remove} />
      </div>
    </Card>
  )
}

function Checklist({ task }: { task: Task }) {
  const { me } = useApp()
  const { replace } = useNav()
  const [draft, setDraft] = useState('')
  const items = task.items ?? [], shops = task.shops ?? []
  const loose = items.filter((i) => !shops.some((shop) => shop.id === i.shop))
  const edit = (change: (items: Item[]) => Item[]) => update((state) => editItems(state, task.id, change))
  const set = (item: Item, change: Partial<Item>) => edit((now) => now.map((i) => (i.id === item.id ? { ...i, ...change } : i)))
  const add = (text: string) => { const more = parseItems(text); setDraft(''); if (more.length) edit((now) => [...now, ...more]) }
  const openShop = (shop?: Shop) => replace(url('/shop', { id: task.id, shop: shop?.id }))
  const options = (item: Item) => ask({
    title: item.text, cancel: 'Anuluj', choices: [
      ...shops.filter((shop) => shop.id !== item.shop).map((shop) => ({ label: `Kup w: ${shop.name}`, run: () => set(item, { shop: shop.id }) })),
      ...(loose.includes(item) ? [] : [{ label: 'Kup gdziekolwiek', run: () => set(item, { shop: undefined }) }]),
      { label: 'Usuń z listy', kind: 'danger', run: () => edit((now) => now.filter((i) => i.id !== item.id)) },
    ],
  })
  const row = (item: Item) => (
    <Check key={item.id} item={item} onChange={() => set(item, { done: !item.done })}>
      <button type="button" aria-label={`Zmień sklep albo usuń: ${item.text}`} onClick={() => options(item)} className="grid size-11 shrink-0 place-items-center text-dim hover:bg-white/10"><Icon name="more" size={22} /></button>
    </Check>
  )
  return (
    <>
      {shops.map((shop) => {
        const here = items.filter((i) => i.shop === shop.id)
        return (
          <div key={shop.id}>
            <div className="flex items-center gap-2 border-b border-white/20 pb-2">
              <button type="button" onClick={() => openShop(shop)} aria-label={`Zmień sklep: ${shop.name}`} className="flex min-h-12 min-w-0 grow items-center gap-3 text-left">
                <Icon name="cart.fill" size={24} className="text-pink" />
                <span className="min-w-0 grow"><span className={cx(HEAD, 'block truncate text-xl leading-6')}>{shop.name}</span><span className="block text-[15px] text-dim">{[here.length > 0 && count(here), distance(me, shop.at)].filter(Boolean).join(' · ')}</span></span>
                <Icon name="edit" className="text-dim" />
              </button>
              <RouteLink title={`Wyznacz cel: ${shop.name}`} icon="route" iconOnly at={shop.at} />
            </div>
            {here.map(row)}
          </div>
        )
      })}
      <div>
        {shops.length > 0 && loose.length > 0 && <h2 className={cx(HEAD, 'text-xl')}>Gdziekolwiek</h2>}
        {loose.map(row)}
        <div className="flex items-center gap-3 border-b border-white/20">
          <Icon name="plus" size={26} className="text-dim" />
          <input value={draft} onChange={(event) => setDraft(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter' && !event.nativeEvent.isComposing) add(draft) }} onBlur={() => add(draft)}
            onPaste={(event) => { const pasted = event.clipboardData.getData('text'); if (pasted.trim().includes('\n')) { event.preventDefault(); add(`${draft} ${pasted}`) } }}
            aria-label="Dopisz do listy" placeholder="Dopisz" autoComplete="off" enterKeyHint="next" className="h-12 min-w-0 grow bg-transparent" />
        </div>
      </div>
      <Button title="Dodaj sklep" icon="cart.fill" onClick={() => openShop()} />
    </>
  )
}
