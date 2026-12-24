// Zbiera ikonki Phosphor (licencja MIT) do src/icons.ts. Symboli iPhone'a Apple nie pozwala używać na stronach.
// Nazwy miejsc i zadań są takie jak w apce na iPhone'a. Użycie: npm run icons
import { readFileSync, writeFileSync } from 'node:fs'

const icons = {
  'jacket.fill': 'hoodie', 'shoe.fill': 'sneaker', 'cart.fill': 'shopping-cart', 'gift.fill': 'gift', 'camera.macro': 'flower', 'eyeglasses': 'eyeglasses',
  'iphone': 'device-mobile', 'pawprint.fill': 'paw-print', 'scissors': 'scissors', 'fork.knife': 'fork-knife', 'takeoutbag.and.cup.and.straw.fill': 'hamburger',
  'cup.and.saucer.fill': 'coffee', 'birthday.cake.fill': 'cake', 'wineglass.fill': 'wine', 'mug.fill': 'beer-stein', 'bed.double.fill': 'bed', 'pills.fill': 'pill',
  'cross.fill': 'first-aid', 'banknote.fill': 'money', 'envelope.fill': 'envelope', 'shield.fill': 'shield', 'building.2.fill': 'buildings', 'building.columns.fill': 'bank',
  'graduationcap.fill': 'graduation-cap', 'book.fill': 'book', 'theatermasks.fill': 'mask-happy', 'dumbbell.fill': 'barbell', 'tree.fill': 'tree', 'star.fill': 'star',
  'tram.fill': 'train', 'bus.fill': 'bus', 'bicycle': 'bicycle', 'parkingsign': 'letter-circle-p', 'fuelpump.fill': 'gas-pump', 'car.fill': 'car', 'bag.fill': 'handbag',
  'mappin': 'map-pin', 'shippingbox.fill': 'package', 'house.fill': 'house', 'wrench.and.screwdriver.fill': 'wrench', 'phone.fill': 'phone',
  map: 'map-trifold', list: 'list-checks:bold', people: 'users', addPerson: 'user-plus', plus: 'plus:bold', heart: 'heart', check: 'check:bold', checked: 'check-circle', circle: 'circle:regular',
  close: 'x:bold', remove: 'x-circle', edit: 'pencil-simple', trash: 'trash', send: 'paper-plane-tilt', bell: 'bell', location: 'navigation-arrow', route: 'arrow-bend-up-right:bold',
  more: 'dots-three:bold', next: 'caret-right:bold', back: 'caret-left:bold', privacy: 'hand-palm', done: 'seal-check', history: 'clock-counter-clockwise:bold', github: 'github-logo', tiktok: 'tiktok-logo', progress: 'chart-line-up:bold',
}
const path = (icon) => {
  const [name, weight = 'fill'] = icon.split(':')
  const svg = readFileSync(`node_modules/@phosphor-icons/core/assets/${weight}/${name}${weight === 'regular' ? '' : `-${weight}`}.svg`, 'utf8')
  const paths = [...svg.matchAll(/<path d="([^"]+)"/g)]
  if (!paths.length || svg.match(/<(?!svg|\/svg|path|\/path)/)) throw new Error(`Nietypowa ikonka ${icon}`)
  return paths.map((p) => p[1]).join('')
}
writeFileSync('src/icons.ts', `// Plik z \`npm run icons\`, nie zmieniaj ręcznie. Phosphor Icons, Copyright (c) 2023 Phosphor Icons, licencja MIT.
export const ICON_PATHS = {
${Object.entries(icons).map(([name, icon]) => `  '${name}': '${path(icon)}',`).join('\n')}
} as const
export type IconName = keyof typeof ICON_PATHS
`)
