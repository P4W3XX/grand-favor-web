'use client'
import { useEffect, useRef, useState } from 'react'
import { lang, tr } from './lang'
import { setTour } from './store'
import { Button, cx, Icon, STRIP } from './ui'

/** Zdjęcie apki z komputera (public/tour, osobne dla każdego języka, okno 800×500), tytuł i opis. */
const STEPS = [
  ['mapa', tr('Zadania są na mapie'), tr('Każda pinezka to zadanie. Różowa jest ważna, a serduszko oznacza, że ktoś bliski to doceni.')],
  ['znajomi', tr('Dodaj bliskich'), tr('W zakładce „Znajomi” naciśnij ikonkę z plusem i wpisz czyjś nick. Komuś bez konta wyślesz link do zadania.')],
  ['grupa', tr('Załóż grupę'), tr('W „Znajomych” naciśnij „Nowa grupa” i zaproś do 4 osób. Wspólne zadania każdy może dodawać, zmieniać i kończyć.')],
  ['zadanie', tr('Zleć zadanie'), tr('Naciśnij plus, wpisz tytuł i wybierz, kto ma to zrobić. Dotknij mapy, żeby wskazać miejsce.')],
  ['karta', tr('Zrób, co trzeba'), tr('Dotknij pinezki, żeby otworzyć zadanie. Strzałka wyznaczy trasę, a na koniec kliknij „Zrobione”.')],
  ['sklepy', tr('Podziel zakupy na sklepy'), tr('W zadaniu z listą naciśnij „Dodaj sklep” i wybierz, co tam kupić. Kropki na mapie łączą zadanie z jego sklepami.')],
  ['wykonane', tr('Zbieraj serduszka'), tr('Dostajesz je za zadania dla rodziny i drugiej połówki. Im więcej serduszek, tym wyższy poziom relacji.')],
] as const

/** Samouczek po założeniu konta. Kroki leżą na sobie, więc okienko nie skacze, a obrazki wczytują się od razu wszystkie. */
export function Tour() {
  const [step, setStep] = useState(0)
  const box = useRef<HTMLDialogElement>(null)
  useEffect(() => { if (!box.current!.open) box.current!.showModal() }, [])
  const close = () => box.current!.close()
  const last = step === STEPS.length - 1
  return (
    <dialog ref={box} aria-label={tr('Jak działa Grand Favor')} onClose={() => setTour(false)} className="m-auto max-h-[calc(100dvh-24px)] w-[min(36rem,calc(100vw-1.5rem))] max-w-none overscroll-contain mission pt-1.5 backdrop:bg-black/50">
      <div aria-live="polite" className="grid">
        {STEPS.map(([image, title, text], i) => (
          <div key={image} className={cx('[grid-area:1/1]', i !== step && 'invisible')}>
            {/* eslint-disable-next-line @next/next/no-img-element -- gotowe małe pliki, nie ma czego zmniejszać */}
            <img src={`/tour/${lang}/${image}.webp`} alt="" width={1064} height={665} draggable={false} className="w-full" />
            <div className="px-5 pt-5 pb-4">
              <h2 className="font-gta pr-9 text-[31px] leading-none font-semibold tracking-[.02em] text-white uppercase"><span className="sr-only">{tr('Krok {0} z {1}: ', i + 1, STEPS.length)}</span>{title}</h2>
              <p className="mt-2">{text}</p>
            </div>
          </div>
        ))}
      </div>
      <div className={cx(STRIP, 'sticky bottom-0 grid grid-cols-2 gap-x-2 gap-y-4 text-[17px]')}>
        <span aria-hidden className="col-span-2 flex gap-1.5">{STEPS.map(([image], i) => <span key={image} className={cx('h-1 grow', i <= step ? 'bg-pink' : 'bg-white/20')} />)}</span>
        {step > 0 && <Button title={tr('Wstecz')} onClick={() => setStep(step - 1)} />}
        <Button main title={last ? tr('Zaczynamy') : tr('Dalej')} onClick={() => (last ? close() : setStep(step + 1))} className={cx(!step && 'col-span-2')} />
      </div>
      {/* Na końcu, żeby po otwarciu zaznaczony był przycisk „Dalej”. 62.5% to wysokość obrazka, więc krzyżyk stoi obok tytułu. */}
      <div className="pointer-events-none absolute inset-x-0 top-1.5 flex justify-end pt-[62.5%]">
        <button type="button" aria-label={tr('Pomiń samouczek')} title={tr('Pomiń samouczek')} onClick={close} className="pointer-events-auto mt-3 mr-2 grid size-11 place-items-center text-white/60 hover:text-white"><Icon name="close" size={18} /></button>
      </div>
    </dialog>
  )
}
