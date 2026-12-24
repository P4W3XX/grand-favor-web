import { tr } from './lang'
import { myInitials, type Profile } from './logic'
import { cx, Section, Sign } from './ui'

/** Zapisuje się w polu emoji, bo wcześniej były tu emoji. '' = inicjały. */
const FACES: [string, string][] = [
  ['', tr('Inicjały')], ['loki', tr('Loki i żółte okulary')], ['warkocze', tr('Dwa warkocze')], ['czapka', tr('Czapka daszkiem do tyłu')], ['okulary', tr('Proste włosy i okulary')], ['broda', tr('Krótkie włosy i broda')],
  ['krecone', tr('Kręcone włosy')], ['zimowa', tr('Zimowa czapka')], ['opaska', tr('Warkoczyki i opaska')], ['luzak', tr('Okulary na głowie')], ['kok', tr('Blond kok')],
]

/** Inicjały albo postać. small: mniejsze, żeby zmieściły się w okienku */
export const FacePicker = ({ profile, onPick, small }: { profile: Profile; onPick: (emoji: string) => void; small?: boolean }) => (
  <Section title={tr('Ikonka')}>
    <div className={cx('grid', small ? 'grid-cols-6 gap-2.5 p-3' : 'grid-cols-4 gap-3 p-4')}>
      {FACES.map(([id, name]) => {
        const face = id && `/faces/${id}.webp`, on = profile.emoji === face
        return (
          <button key={id} type="button" aria-pressed={on} aria-label={name} title={name} onClick={() => onPick(face)}
            className={cx('grid aspect-square w-full place-items-center overflow-hidden font-head leading-none', small ? 'text-[23px]' : 'text-[30px]', on ? 'bg-pink text-onpink outline-3 outline-offset-2 outline-pink' : 'bg-white/10 hover:brightness-110')}><Sign text={face || myInitials(profile)} className="size-full" /></button>
        )
      })}
    </div>
  </Section>
)
