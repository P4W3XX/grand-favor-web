'use client'
import { useSearchParams } from 'next/navigation'
import { useRef, useState, type ClipboardEvent, type KeyboardEvent } from 'react'
import { cloud } from '../../cloud'
import { ICONS, itemsFrom, newId, parseAmount, parseItems, type Icon as TaskIcon, type Task } from '../../logic'
import { setParams, taskUrl, useNav } from '../../nav'
import { ask, reticle, update, useApp } from '../../store'
import { Button, cx, Field, Icon, Row, Section, Select, Sheet, taskBadge, Toggle } from '../../ui'

const NOBODY = '' as const // lista potrzebuje wartości także dla „Ja”, „Nikt” i „Inicjały”
const KINDS = { plain: 'Zwykłe', list: 'Lista', goal: 'Postęp' }
type Kind = keyof typeof KINDS
type Line = { id: string; text: string; done?: boolean; focus?: boolean }

export default function Add() {
  const params = useSearchParams()
  return <TaskForm key={`${params.get('id')} ${params.get('doer')}`} />
}

/** Nowe zadanie albo zmiana zadania `id`. */
function TaskForm() {
  const state = useApp()
  const people = state.people.filter((p) => !p.status) // zaproszenie musi być najpierw przyjęte
  const { back, replace } = useNav()
  // Miejsce siedzi w adresie, bo mapa chowa po nim celownik.
  const params = useSearchParams()
  const [task] = useState(() => state.tasks.find((t) => t.id === params.get('id')))
  const place = params.get('place') !== 'no'
  const setPlace = (on: boolean) => setParams({ place: on ? undefined : 'no' })
  const [placeChosen, setPlaceChosen] = useState(!!task)
  const [title, setTitle] = useState(task?.title ?? '')
  // Nazwa dotknięta na mapie trafia do opisu i zmienia się z kolejnym dotknięciem, dopóki nie ma tam własnego tekstu.
  const name = (params.get('name') ?? '').slice(0, 240)
  const [typed, setTyped] = useState(task?.text || undefined)
  const text = typed ?? name
  const [kind, setKind] = useState<Kind>(task?.goal ? 'goal' : task?.items ? 'list' : 'plain')
  const [lines, setLines] = useState<Line[]>(() => [...(task?.items ?? []).map(({ id, text, done }) => ({ id, text, done })), { id: newId(), text: '', focus: !task?.items }])
  const [target, setTarget] = useState(task?.goal ? String(task.goal.target).replace('.', ',') : '')
  const [unit, setUnit] = useState(task?.goal?.unit ?? '')
  const [doer, setDoer] = useState(task?.doer ?? people.find((p) => p.id === params.get('doer'))?.id ?? NOBODY)
  const [fan, setFan] = useState(task?.fan ?? NOBODY)
  const [big, setBig] = useState(!!task?.big)
  const [icon, setIcon] = useState<TaskIcon | typeof NOBODY>(task?.icon ?? NOBODY)
  // Serduszka są tylko dla bliskich i nie dla osoby, która sama robi zadanie.
  const fans = people.filter((p) => p.relation !== 'friend' && p.id !== doer)
  const goal = parseAmount(target)

  const choose = (next: Kind) => {
    setKind(next)
    if (!placeChosen) setPlace(next !== 'goal') // zbieranie zwykle nie ma miejsca, ale można je włączyć
  }

  const close = () => (task ? replace(taskUrl(task.id)) : back())
  const check = () => {
    const lost = kind !== 'list' && (task?.items?.length || task?.shops?.length) ? 'Lista i sklepy z tego zadania znikną.'
      : kind !== 'goal' && task?.goal?.now ? 'Dotychczasowy postęp zniknie.' : undefined
    if (!lost) return save()
    ask({ title: 'Zmienić rodzaj zadania?', text: lost, cancel: 'Wróć', choices: [{ label: 'Zmień', kind: 'danger', run: save }] })
  }
  const save = () => {
    const id = task?.id ?? newId()
    const next: Task = {
      id, title: title.trim(), text: text.trim(), at: place ? reticle.at?.() ?? task?.at ?? null : null, doer: doer || null, fan: fan || null,
      ...(kind === 'list' && { items: itemsFrom(lines, task?.items), shops: task?.shops }),
      ...(kind === 'goal' && { goal: { now: task?.goal?.now ?? 0, target: goal!, unit: unit.trim() } }),
      ...(big && { big }),
      ...(icon && { icon }),
    }
    update((state) => ({ ...state, tasks: task ? state.tasks.map((t) => (t.id === id ? next : t)) : [...state.tasks, next] }))
    replace(taskUrl(id))
  }

  return (
    <Sheet title={task ? 'Edytuj zadanie' : 'Nowe zadanie'} close={close} left={<Button title="Anuluj" icon="close" iconOnly onClick={close} />}
      right={<Button main title={task ? 'Zapisz' : 'Dodaj'} disabled={!title.trim() || (kind === 'goal' && !goal)} onClick={check} />}>
      <Section>
        <Field label="Tytuł, np. Kup kwiaty" value={title} maxLength={60} onChange={(event) => setTitle(event.target.value)} />
        <textarea aria-label="Opis" placeholder="Opis" value={text} maxLength={240} rows={1} onChange={(event) => setTyped(event.target.value)} className="block field-sizing-content max-h-32 min-h-13 w-full resize-none bg-transparent px-4 py-3.5" />
      </Section>
      <Section footer={kind === 'plain' ? undefined : kind === 'list' ? 'Enter dodaje kolejną rzecz. Możesz też wkleić gotową listę.' : goal ? 'Postęp dodasz potem w zadaniu jednym dotknięciem.' : 'Wpisz, ile trzeba uzbierać albo zrobić.'}>
        <div role="radiogroup" aria-label="Rodzaj zadania" className="flex gap-1 p-1.5">
          {(Object.keys(KINDS) as Kind[]).map((value) => (
            <label key={value} className={cx('grid h-10 grow basis-0 cursor-pointer place-items-center rounded-(--corner,9999px) text-[15px] font-semibold has-focus-visible:outline-2 has-focus-visible:outline-pink', kind === value ? 'bg-pink text-onpink' : 'hover:bg-white/5')}>
              <input type="radio" name="kind" checked={kind === value} onChange={() => choose(value)} className="sr-only" />{KINDS[value]}
            </label>
          ))}
        </div>
        {kind === 'list' && lines.map((line) => <LineField key={line.id} line={line} only={lines.length === 1} change={setLines} />)}
        {kind === 'goal' && <Field label="Ile? np. 500" inputMode="decimal" value={target} maxLength={12} onChange={(event) => setTarget(event.target.value)} />}
        {kind === 'goal' && <Field label="Czego? np. zł, km, stron" autoCapitalize="none" value={unit} maxLength={12} onChange={(event) => setUnit(event.target.value)} />}
      </Section>
      <Section footer="Duży priorytet to różowa pinezka, a zwykły ciemna.">
        <Toggle label="Duży priorytet" on={big} onChange={setBig} />
        <div className="px-4 pt-3.5 pb-4">
          <p aria-hidden className="mb-3 flex justify-between"><span>Obrazek</span><span className="text-dim">{icon ? ICONS[icon] : 'Inicjały'}</span></p>
          <div role="radiogroup" aria-label="Obrazek" className="grid grid-cols-7 gap-1.5">
            {[NOBODY, ...(Object.keys(ICONS) as TaskIcon[])].map((value) => {
              const label = value ? ICONS[value] : 'Inicjały'
              return (
                <label key={value} title={label} className={cx('relative grid aspect-square cursor-pointer place-items-center rounded-(--corner,14px) has-focus-visible:outline-2 has-focus-visible:outline-pink', icon === value ? 'bg-pink text-onpink' : 'bg-white/10 hover:bg-white/15')}>
                  <input type="radio" name="icon" aria-label={label} checked={icon === value} onChange={() => setIcon(value)} className="sr-only" />
                  {value ? <Icon name={value} size={24} /> : <span aria-hidden className="pt-0.5 font-head text-2xl leading-none">{taskBadge({ doer: doer || null, fan: fan || null }, state, false).text}</span>}
                </label>
              )
            })}
          </div>
        </div>
      </Section>
      <Section footer={place ? 'Przesuń mapę albo dotknij na niej miejsca, żeby ustawić celownik.' : undefined}>
        <Toggle label="Miejsce na mapie" on={place} onChange={(on) => { setPlaceChosen(true); setPlace(on) }} />
      </Section>
      <Section footer={people.find((p) => p.id === doer)?.user ? 'Zadanie od razu pojawi się u tej osoby.' : doer && cloud ? 'Po dodaniu wyślesz tej osobie link do zadania.' : undefined}>
        <Select label="Kto robi?" value={doer} options={[[NOBODY, 'Ja'], ...people.map((p) => [p.id, p.name] as const)]} onChange={(id) => { setDoer(id); if (id === fan) setFan(NOBODY) }} />
        <Select label="Kto to doceni?" value={fan} options={[[NOBODY, 'Nikt'], ...fans.map((p) => [p.id, p.name] as const)]} onChange={setFan} />
      </Section>
    </Sheet>
  )
}

/** Jedna rzecz na liście. Enter otwiera pod nią następną. */
function LineField({ line, only, change }: { line: Line; only: boolean; change: (next: (lines: Line[]) => Line[]) => void }) {
  const field = useRef<HTMLInputElement>(null)
  const split = (value: string) => {
    const [first, ...more] = parseItems(value)
    if (!first) return field.current!.blur() // Enter w pustym wierszu kończy listę
    change((lines) => lines.flatMap((l) => (l.id === line.id ? [{ ...l, text: first.text }, ...more, { id: newId(), text: '', focus: true }] : [l])))
  }
  const key = (event: KeyboardEvent) => { if (event.key === 'Enter' && !event.nativeEvent.isComposing) { event.preventDefault(); split(line.text) } }
  // Zwykłe pole zlepia wklejone linie w jedną, więc listę dzielimy sami.
  const paste = (event: ClipboardEvent) => {
    const pasted = event.clipboardData.getData('text')
    if (pasted.trim().includes('\n')) { event.preventDefault(); split(`${line.text} ${pasted}`) }
  }
  return (
    <Row>
      <Icon name={line.done ? 'checked' : 'circle'} size={24} className={line.done ? 'text-pink' : 'text-dim'} />
      <input ref={field} value={line.text} autoFocus={line.focus} aria-label="Rzecz na liście" placeholder="Dodaj rzecz, np. Mleko" maxLength={2000} autoComplete="off" enterKeyHint="next" className="h-13 min-w-0 grow bg-transparent"
        onChange={(event) => change((lines) => lines.map((l) => (l.id === line.id ? { ...l, text: event.target.value } : l)))} onKeyDown={key} onPaste={paste} />
      {!only && <button type="button" aria-label={`Usuń z listy: ${line.text || 'pusty wiersz'}`} onClick={() => change((lines) => lines.filter((l) => l.id !== line.id))} className="-mr-2 grid size-10 place-items-center rounded-full text-dim hover:bg-white/10"><Icon name="remove" size={22} /></button>}
    </Row>
  )
}
