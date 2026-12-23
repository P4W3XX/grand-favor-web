import { ICON_PATHS, type IconName } from './icons'

export const TILE_SCALE = 3
const DARK = '#1b1a24'
const TILE = 'M8 2H22A6 6 0 0 1 28 8V22A6 6 0 0 1 22 28H19L15 33L11 28H8A6 6 0 0 1 2 22V8A6 6 0 0 1 8 2Z'
const DISC = 'M15 33L10.5 27.2A13 13 0 1 1 19.5 27.2Z'
const OCTAGON = 'M10 2H20L28 10V20L20 28H19L15 33L11 28H10L2 20V10Z'
/** Kolory i kształty rodzajów miejsc jak na mapie w GTA 6, blade odcienie trochę mocniejsze. Bez kształtu = sam kolorowy znak z konturem. */
const LOOKS: [string, string | undefined, IconName[]][] = [
  ['#ffb3c1', TILE, ['jacket.fill', 'shoe.fill', 'gift.fill', 'bag.fill', 'eyeglasses', 'iphone', 'camera.macro']],
  ['#7fd6ff', TILE, ['cart.fill', 'fork.knife', 'takeoutbag.and.cup.and.straw.fill', 'cup.and.saucer.fill', 'birthday.cake.fill']],
  ['#c39bff', TILE, ['wineglass.fill', 'mug.fill', 'theatermasks.fill']],
  ['#53f5dc', TILE, ['bed.double.fill', 'car.fill', 'fuelpump.fill']],
  ['#ffd14f', OCTAGON, ['star.fill', 'building.columns.fill']],
  ['#a5b4ff', DISC, ['dumbbell.fill', 'shield.fill']],
  ['#ff7f8e', DISC, ['cross.fill', 'pills.fill']],
  ['#ffab5e', TILE, ['graduationcap.fill', 'book.fill', 'envelope.fill']],
  ['#6fe58b', TILE, ['banknote.fill']],
  ['#53f5dc', undefined, ['tram.fill', 'bus.fill', 'parkingsign', 'bicycle']],
  ['#6fe58b', undefined, ['tree.fill']],
  ['#a5b4ff', undefined, ['pawprint.fill']],
  ['#ffb3c1', undefined, ['scissors']],
]

/** Ikonka miejsca na mapę: kolorowy znaczek z dzióbkiem i ciemnym konturem albo sam znak. Miejsce wskazuje dół obrazka. */
export function poiTile(name: IconName) {
  const [color, outline] = LOOKS.find(([, , icons]) => icons.includes(name)) ?? ['#fff', undefined]
  const canvas = document.createElement('canvas')
  canvas.width = 30 * TILE_SCALE; canvas.height = 35 * TILE_SCALE
  const c = canvas.getContext('2d')!
  const draw = (path: string, fill: string, stroke = 0) => {
    const shape = new Path2D(path)
    c.lineWidth = stroke; c.lineJoin = 'round'; c.strokeStyle = DARK; c.fillStyle = fill
    if (stroke) c.stroke(shape)
    c.fill(shape)
  }
  c.scale(TILE_SCALE, TILE_SCALE)
  if (outline) draw(outline, color, 3)
  const size = outline ? 18 : 25
  c.translate((30 - size) / 2, outline ? 6 : 34 - size); c.scale(size / 256, size / 256)
  draw(ICON_PATHS[name], outline ? DARK : color, outline ? 0 : 44)
  return c.getImageData(0, 0, canvas.width, canvas.height)
}
