'use client'
import { useSearchParams } from 'next/navigation'
import { useRef, useState, type ClipboardEvent, type KeyboardEvent } from 'react'
import { cloud } from '../../cloud'
import { ICONS, itemsFrom, mergeEdit, newId, parseAmount, parseItems, type Icon as TaskIcon, type Task } from '../../logic'
import { setParams, taskUrl, useNav } from '../../nav'
import { ask, reticle, update, useApp } from '../../store'
import { Button, cx, Field, Icon, Row, Section, Select, Sheet, taskBadge, Toggle } from '../../ui'

const NOBODY = '' as const // lista potrzebuje wartości także dla „Ja”, „Nikt” i „Inicjały”
const KINDS = { plain: ['Zwykłe', 'check'], list: ['Lista', 'list'], goal: ['Postęp', 'progress'] } as const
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
  // Miejsce siedzi w adresie, bo mapa chowa po nim celownik. „yes” ustawia mapa, gdy ktoś wybierze na niej miejsce.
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
  // Zadanie robi osoba albo cała grupa, więc `doer` to id jednej z nich. Z grupy nie da się go wyjąć, bo zniknęłoby reszcie.
  const groups = (state.groups ?? []).filter((g) => !g.by && (!task?.group || g.id === task.group.id))
  const [doer, setDoer] = useState(task?.group?.id ?? task?.doer ?? [...people, ...groups].find((x) => x.id === params.get('doer'))?.id ?? NOBODY)
  const group = task?.group ?? groups.find((g) => g.id === doer)
  const [fan, setFan] = useState(task?.fan ?? NOBODY)
  const [big, setBig] = useState(!!task?.big)
  const [icon, setIcon] = useState<TaskIcon | typeof NOBODY>(task?.icon ?? NOBODY)
  // Serduszka są tylko dla bliskich i nie dla osoby, która sama robi zadanie.
  const fans = people.filter((p) => p.relation !== 'friend' && p.id !== doer)
  const goal = parseAmount(target)

  const choose = (next: Kind) => {
    setKind(next)
    if (!placeChosen && params.get('place') !== 'yes') setPlace(next !== 'goal' && !!reticle.near?.()) // zbieranie zwykle nie ma miejsca, ale można je włączyć
  }

  const written = title.trim() !== (task?.title ?? '') || (typed ?? '') !== (task?.text ?? '') || lines.some(({ text }) => text.trim() && !task?.items?.some((i) => i.text === text))
  const leave = () => (task ? replace(taskUrl(task.id)) : back())
  const close = () => (written ? ask({ title: task ? 'Porzucić zmiany?' : 'Porzucić zadanie?', text: 'To, co jest wpisane, zniknie.', cancel: 'Wróć', choices: [{ label: 'Porzuć', kind: 'danger', run: leave }] }) : leave())
  const check = () => {
    const lost = kind !== 'list' && (task?.items?.length || task?.shops?.length) ? 'Lista i sklepy z tego zadania znikną.'
      : kind !== 'goal' && task?.goal?.now ? 'Dotychczasowy postęp zniknie.' : undefined
    if (!lost) return save()
    ask({ title: 'Zmienić rodzaj zadania?', text: lost, cancel: 'Wróć', choices: [{ label: 'Zmień', kind: 'danger', run: save }] })
  }
  const save = () => {
    const id = task?.id ?? newId()
    const spot = reticle.at?.() ?? task?.at ?? null
    const next: Task = {
      id, title: title.trim(), text: text.trim(), at: !place ? null : task?.at?.every((x, n) => Math.abs(x - (spot?.[n] ?? x)) < 1e-5) ? task.at : spot, // celownik oddaje to samo miejsce z drobną różnicą
      doer: group ? null : doer || null, fan: group ? null : fan || null, ...(group && { group: { id: group.id, name: group.name } }),
      ...(kind === 'list' && { items: itemsFrom(lines, task?.items), shops: task?.shops }),
      ...(kind === 'goal' && { goal: { now: task?.goal?.now ?? 0, target: goal!, unit: unit.trim() } }),
      ...(big && { big }),
      ...(icon && { icon }),
    }
    update((state) => ({ ...state, tasks: task ? state.tasks.map((t) => (t.id === id ? mergeEdit(task, next, t) : t)) : [...state.tasks, next] }))
    replace(taskUrl(id))
  }

  return (
    <Sheet title={task ? 'Edytuj zadanie' : 'Nowe zadanie'} close={close} left={<Button title="Anuluj" icon="close" iconOnly onClick={close} />}
      right={<Button main title={task ? 'Zapisz' : 'Dodaj'} disabled={!title.trim() || (kind === 'goal' && !goal)} onClick={check} />}>
      <Section>
        <Field label="Tytuł, np. Kup kwiaty" value={title} maxLength={60} onChange={(event) => setTitle(event.target.value)} />
        <textarea aria-label="Opis" placeholder="Opis" value={text} maxLength={240} rows={1} onChange={(event) => setTyped(event.target.value)} className="block field-sizing-content max-h-32 min-h-13 w-full resize-none bg-transparent px-4 py-3.5" />
      </Section>
      <Section footer={kind === 'plain' ? 'Jedna rzecz do zrobienia.' : kind === 'list' ? 'Enter dodaje kolejną rzecz. Możesz też wkleić gotową listę.' : goal ? 'Postęp dodasz potem w zadaniu jednym dotknięciem.' : 'Wpisz, ile trzeba uzbierać albo zrobić.'}>
        <div role="radiogroup" aria-label="Rodzaj zadania" className="flex gap-1 p-1.5">
          {(Object.keys(KINDS) as Kind[]).map((value) => (
            <label key={value} className={cx('flex h-10 grow basis-0 cursor-pointer items-center justify-center gap-1.5 text-[15px] font-semibold has-focus-visible:outline-2 has-focus-visible:outline-pink', kind === value ? 'bg-pink text-onpink' : 'hover:bg-white/5')}>
              <input type="radio" name="kind" checked={kind === value} onChange={() => choose(value)} className="sr-only" /><Icon name={KINDS[value][1]} size={18} />{KINDS[value][0]}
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
                <label key={value} title={label} className={cx('relative grid aspect-square cursor-pointer place-items-center has-focus-visible:outline-2 has-focus-visible:outline-pink', icon === value ? 'bg-pink text-onpink' : 'bg-white/10 hover:bg-white/15')}>
                  <input type="radio" name="icon" aria-label={label} checked={icon === value} onChange={() => setIcon(value)} className="sr-only" />
                  {value ? <Icon name={value} size={24} /> : <span aria-hidden className="pt-0.5 font-head text-2xl leading-none">{taskBadge({ doer: doer || null, fan: fan || null, group }, state, false).text}</span>}
                </label>
              )
            })}
          </div>
        </div>
      </Section>
      <Section footer={place ? `${name && `Wybrane: ${name}. `}Przesuń mapę albo dotknij na niej miejsca, żeby je zmienić.` : 'Przesuń mapę albo dotknij na niej miejsca, a włączy się samo.'}>
        <Toggle label="Miejsce na mapie" on={place} onChange={(on) => { setPlaceChosen(true); setPlace(on) }} />
      </Section>
      <Section footer={group ? 'Zadanie zobaczy cała grupa. Każdy może je zmienić i zrobić.' : people.find((p) => p.id === doer)?.user ? 'Zadanie od razu pojawi się u tej osoby.' : doer && cloud ? 'Po dodaniu wyślesz tej osobie link do zadania.' : undefined}>
        <Select label="Kto robi?" value={doer} options={task?.group ? [[task.group.id, `Grupa: ${task.group.name}`]] : [[NOBODY, 'Ja'], ...groups.map((g) => [g.id, `Grupa: ${g.name}`] as const), ...people.map((p) => [p.id, p.name] as const)]} onChange={(id) => { setDoer(id); if (id === fan) setFan(NOBODY) }} />
        {!group && <Select label="Kto to doceni?" value={fan} options={[[NOBODY, 'Nikt'], ...fans.map((p) => [p.id, p.name] as const)]} onChange={setFan} />}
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
