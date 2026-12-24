import type { StyleSpecification } from 'maplibre-gl'
import { lang } from './lang'
import type { LngLat } from './logic'

// Kolory zdjęte ze screenów GTA (dzień i noc), dane: OpenStreetMap (schemat OpenMapTiles).
const DAY = {
  land: '#76a591', wood: '#699979', park: '#539376', farm: '#83a174', sand: '#d6cca3', ice: '#d5dde4',
  city: '#adb5bd', water: '#4da9c5', road: '#d4d3df', path: '#c6c8d3', apron: '#c2c5ce',
  highway: '#dcdcd3', stripe: '#d8ca97', rail: '#96a3b8',
  low: '#9eb2cd', mid: '#8fa4c4', high: '#8096ba', edge: '#7d90b2', relief: 1,
  halo: '#1f202d', waterName: '#24597a',
}
const NIGHT: typeof DAY = {
  land: '#0e1330', wood: '#083a40', park: '#004f47', farm: '#122a3a', sand: '#4f4a60', ice: '#4b5b83',
  city: '#13183a', water: '#4a4a80', road: '#666c84', path: '#454b66', apron: '#2a3150',
  highway: '#9293a4', stripe: '#6f7288', rail: '#3f4662',
  low: '#2f3b5e', mid: '#374669', high: '#4b5b83', edge: '#1b2247', relief: 0.25,
  halo: '#0b0d20', waterName: '#a5a6d6',
}

const zoomed = (...stops: number[]) => ['interpolate', ['exponential', 1.6], ['zoom'], ...stops]
const is = (...classes: string[]) => ['match', ['get', 'class'], classes, true, false]
const fill = (id: string, layer: string, color: unknown, filter?: unknown, extra = {}) =>
  ({ id, type: 'fill', source: 'osm', 'source-layer': layer, paint: { 'fill-color': color }, ...(filter ? { filter } : {}), ...extra })
const line = (id: string, layer: string, color: string, width: unknown, filter: unknown, paint = {}, minzoom = 0) =>
  ({ id, type: 'line', source: 'osm', 'source-layer': layer, minzoom, filter,
    layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': color, 'line-width': width, ...paint } })
const placeName = ['coalesce', ['get', `name:${lang}`], ['get', 'name:latin'], ['get', 'name']]
const HEAD = 'Barlow Condensed', TEXT = 'Albert Sans'
// Nazwy miast wąskie i wielkimi literami, a dzielnice zwykłym pismem, jak na mapie w GTA.
const PLAIN = { 'text-font': [TEXT], 'text-transform': 'none', 'text-letter-spacing': 0.03 }
const label = (id: string, layer: string, filter: unknown, size: unknown, halo: string, extra: { layout?: object; minzoom?: number; maxzoom?: number } = {}, color = '#fff') =>
  ({ id, type: 'symbol', source: 'osm', 'source-layer': layer, ...(filter ? { filter } : {}),
    layout: { 'text-field': placeName, 'text-font': [HEAD],
      'text-transform': 'uppercase', 'text-letter-spacing': 0.02, 'text-size': size, 'text-max-width': 9, ...extra.layout },
    paint: { 'text-color': color, 'text-halo-color': halo, 'text-halo-width': 1.8, 'text-halo-blur': 0 },
    minzoom: extra.minzoom ?? 0, maxzoom: extra.maxzoom ?? 24 })

const highway = is('motorway', 'trunk')
const highwayWidth = zoomed(5, 0.6, 9, 2, 13, 6, 16, 20, 19, 80)
// Mniejsza liczba = ważniejsze miejsce w okolicy. Przystanki i bankomaty ustępują reszcie, bo jest ich najwięcej.
const poiRank = ['+', ['coalesce', ['get', 'rank'], 999], ['match', ['get', 'subclass'], ['tram_stop', 'bus_stop', 'atm', 'parking'], 1000, 0]]
// Ikonka i rodzaje miejsc, które ją dostają (class albo subclass z OpenMapTiles). Obrazki rysuje poiTile.ts.
export const POI = {
  'jacket.fill': ['clothing_store', 'boutique', 'tailor', 'fabric', 'second_hand'],
  'shoe.fill': ['shoes'],
  'cart.fill': ['grocery', 'supermarket', 'convenience', 'general', 'greengrocer', 'frozen_food', 'wholesale', 'butcher'],
  'gift.fill': ['gift', 'toys', 'jewelry', 'watches'],
  'camera.macro': ['florist', 'garden_centre'],
  'eyeglasses': ['optician'],
  'iphone': ['mobile_phone', 'electronics', 'computer', 'hifi'],
  'pawprint.fill': ['pet', 'veterinary', 'zoo', 'dog_park'],
  'scissors': ['hairdresser', 'beauty'],
  'fork.knife': ['restaurant', 'food_court'],
  'takeoutbag.and.cup.and.straw.fill': ['fast_food'],
  'cup.and.saucer.fill': ['cafe', 'coffee', 'tea'],
  'birthday.cake.fill': ['bakery', 'pastry', 'confectionery', 'chocolate', 'ice_cream'],
  'wineglass.fill': ['bar', 'alcohol_shop', 'nightclub'],
  'mug.fill': ['beer'],
  'bed.double.fill': ['lodging'],
  'pills.fill': ['pharmacy', 'chemist'],
  'cross.fill': ['hospital', 'doctors', 'dentist', 'clinic'],
  'banknote.fill': ['bank', 'atm'],
  'envelope.fill': ['post'],
  'shield.fill': ['police', 'fire_station'],
  'building.2.fill': ['office'],
  'building.columns.fill': ['museum', 'art_gallery', 'town_hall', 'place_of_worship'],
  'graduationcap.fill': ['school', 'college', 'kindergarten'],
  'book.fill': ['library', 'books'],
  'theatermasks.fill': ['theatre', 'cinema', 'music', 'escape_game'],
  'dumbbell.fill': ['sports_centre', 'stadium', 'swimming_pool', 'swimming', 'yoga', 'golf', 'ice_rink', 'pitch', 'sports'],
  'tree.fill': ['park', 'garden', 'playground', 'campsite'],
  'star.fill': ['attraction', 'castle', 'monument'],
  'tram.fill': ['railway'],
  'bus.fill': ['bus'],
  'bicycle': ['bicycle', 'bicycle_rental', 'bicycle_parking'],
  'parkingsign': ['parking'],
  'fuelpump.fill': ['fuel'],
  'car.fill': ['car', 'car_repair', 'car_parts'],
  'bag.fill': ['shop'],
  'mappin': [], // cała reszta
}
const poiIcon = (by: string, other: unknown) => ['match', ['get', by], ...Object.entries(POI).filter(([, kinds]) => kinds.length).flatMap(([icon, kinds]) => [kinds, icon]), other]
export const NAMES_FROM = 17.5
const buildingColor = (C: typeof DAY) => ['interpolate', ['linear'], ['coalesce', ['get', 'render_height'], 5], 0, C.low, 15, C.mid, 60, C.high]

// Osobny plik ma polskie znaki, a osobny resztę.
const EXT = ['U+0100-02BA', 'U+1E00-1E9F'], LATIN = ['U+0000-00FF', 'U+2000-206F']
const FONTS = {
  [HEAD]: [
    { url: new URL('@fontsource/barlow-condensed/files/barlow-condensed-latin-600-normal.woff2', import.meta.url).href, 'unicode-range': LATIN },
    { url: new URL('@fontsource/barlow-condensed/files/barlow-condensed-latin-ext-600-normal.woff2', import.meta.url).href, 'unicode-range': EXT },
  ],
  [TEXT]: [
    { url: new URL('@fontsource/albert-sans/files/albert-sans-latin-600-normal.woff2', import.meta.url).href, 'unicode-range': LATIN },
    { url: new URL('@fontsource/albert-sans/files/albert-sans-latin-ext-600-normal.woff2', import.meta.url).href, 'unicode-range': EXT },
  ],
}

export type NearName = { at: LngLat; name: string; label: string; far: number }
/** Cała mapa: kolory dnia albo nocy, bryły budynków, nazwy blisko środka i linie od otwartego zadania do jego sklepów (`lines`). Zmiany mapa nanosi sama, bez wczytywania od nowa. */
export const mapStyle = ({ dark, is3d, near = [], lines = [] }: { dark: boolean; is3d: boolean; near?: NearName[]; lines?: [LngLat, LngLat][] }) => { const C = dark ? NIGHT : DAY; return {
  version: 8,
  'font-faces': FONTS,
  sources: {
    osm: { type: 'vector', url: 'https://tiles.openfreemap.org/planet' },
    relief: { type: 'raster', tiles: ['https://tiles.openfreemap.org/natural_earth/ne2sr/{z}/{x}/{y}.png'], tileSize: 256, maxzoom: 6 },
    near: { type: 'geojson', data: { type: 'FeatureCollection', features: near.map(({ at, ...properties }) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: at }, properties })) } },
    lines: { type: 'geojson', data: { type: 'Feature', geometry: { type: 'MultiLineString', coordinates: lines }, properties: {} } },
  },
  layers: [
    // Z bliska teren bez opisu to zwykle zabudowa, więc jest szary jak miasto, a z daleka zielony.
    { id: 'land', type: 'background', paint: { 'background-color': ['interpolate', ['linear'], ['zoom'], 11, C.land, 12.5, C.city] } },
    { id: 'relief', type: 'raster', source: 'relief', maxzoom: 9,
      paint: { 'raster-saturation': -0.6, 'raster-brightness-max': C.relief, 'raster-opacity': ['interpolate', ['linear'], ['zoom'], 0, 0.4, 6, 0.3, 9, 0] } },
    fill('farm', 'landcover', C.farm, is('farmland')),
    fill('city', 'landuse', C.city, is('residential', 'commercial', 'industrial', 'retail', 'suburb', 'quarter', 'neighbourhood',
      'school', 'university', 'college', 'hospital', 'railway', 'bus_station', 'garages', 'military')),
    fill('wood', 'landcover', C.wood, is('wood', 'wetland')),
    fill('grass', 'landcover', C.park, is('grass')),
    fill('greenuse', 'landuse', C.park, is('cemetery', 'pitch', 'playground', 'zoo', 'stadium', 'track')),
    fill('sand', 'landcover', C.sand, is('sand')),
    fill('ice', 'landcover', C.ice, is('ice')),
    fill('water', 'water', C.water, ['!=', ['get', 'brunnel'], 'tunnel']),
    line('river', 'waterway', C.water, zoomed(8, 0.6, 14, 3, 18, 14), ['!=', ['get', 'brunnel'], 'tunnel']),
    fill('apron', 'aeroway', C.apron, ['==', ['geometry-type'], 'Polygon']),
    fill('plaza', 'transportation', C.path, ['==', ['geometry-type'], 'Polygon']),
    line('runway', 'aeroway', C.road, zoomed(10, 1, 14, 14, 17, 70), is('runway')),
    line('taxiway', 'aeroway', C.road, zoomed(11, 0.4, 14, 3, 17, 18), is('taxiway')),
    line('path', 'transportation', C.path, zoomed(14, 0.6, 17, 3, 19, 7), is('path', 'track'), {}, 14),
    line('service', 'transportation', C.road, zoomed(14, 0.8, 16, 4, 19, 20), is('service'), {}, 14),
    line('minor', 'transportation', C.road, zoomed(11, 0.4, 13, 1.8, 16, 12, 19, 52), is('minor'), {}, 11),
    line('main', 'transportation', C.road, zoomed(7, 0.5, 11, 1.8, 13, 4, 16, 17, 19, 68), is('primary', 'secondary', 'tertiary')),
    line('rail', 'transportation', C.rail, zoomed(10, 0.5, 14, 1.4, 17, 4), is('rail'), {}, 10),
    line('highway', 'transportation', C.highway, highwayWidth, highway),
    line('highway-stripe', 'transportation', C.stripe, zoomed(12, 0.3, 16, 3, 19, 11), highway,
      { 'line-gap-width': zoomed(12, 1, 16, 5, 19, 22) }, 12),
    // Granice państw i województw, a od zbliżenia 9 także powiatów. Z bliska tylko by przeszkadzały.
    { ...line('border', 'boundary', '#fff', zoomed(2, 0.6, 7, 1.6, 12, 3), ['all', ['step', ['zoom'], ['<=', ['get', 'admin_level'], 4], 9, ['<=', ['get', 'admin_level'], 6]], ['!=', ['get', 'maritime'], 1]], { 'line-opacity': 0.9 }), maxzoom: 14 },
    fill('building-shadow', 'building', C.edge, null, { minzoom: 15, paint: { 'fill-color': C.edge, 'fill-translate': [2, 2] } }),
    fill('building', 'building', null, null, { minzoom: 13, paint: { 'fill-color': buildingColor(C), 'fill-outline-color': C.edge } }),
    { id: 'building-3d', type: 'fill-extrusion', source: 'osm', 'source-layer': 'building', minzoom: 13, filter: ['!=', ['get', 'hide_3d'], true],
      layout: { visibility: is3d ? 'visible' : 'none' },
      paint: { 'fill-extrusion-color': buildingColor(C), 'fill-extrusion-height': ['coalesce', ['get', 'render_height'], 5], 'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0] } },
    { id: 'lines', type: 'line', source: 'lines', layout: { 'line-cap': 'round' }, paint: { 'line-color': '#f584ae', 'line-width': 5, 'line-dasharray': [0.01, 2] } }, // prawie zerowa kreska z okrągłym końcem to kropka
    // Nazwy miejsc blisko środka ekranu. Leżą pod ikonkami, więc żadnej nie wypychają, a same szukają wolnej strony.
    { ...label('near-name', '', null, 13, C.halo, { minzoom: NAMES_FROM, layout: { ...PLAIN, 'text-field': ['get', 'label'], 'text-variable-anchor': ['top', 'top-left', 'top-right', 'left', 'right'], 'text-radial-offset': 0.7, 'text-padding': 0, 'symbol-sort-key': ['get', 'far'] } }),
      source: 'near', 'source-layer': undefined },
    // Sklepy i miejsca: im bliżej, tym więcej, a od zbliżenia 17 wszystkie, które się mieszczą.
    { id: 'poi', type: 'symbol', source: 'osm', 'source-layer': 'poi', minzoom: 15,
      filter: ['all', ['has', 'name'], ['step', ['zoom'], ['<=', poiRank, 10], 16, ['<=', poiRank, 100], 17, true]],
      layout: { 'icon-image': poiIcon('subclass', poiIcon('class', 'mappin')), 'icon-anchor': 'bottom', 'icon-padding': 2, 'symbol-sort-key': poiRank,
        'icon-size': ['interpolate', ['linear'], ['zoom'], 15, 0.75, 17, 1] } },
    label('street-name', 'transportation_name', is('primary', 'secondary', 'tertiary', 'minor'), 14, C.halo,
      { minzoom: 15, layout: { 'symbol-placement': 'line' } }),
    { ...label('water-name', 'water_name', null, 16, C.halo, { layout: PLAIN }, C.waterName), paint: { 'text-color': C.waterName } },
    label('district', 'place', is('suburb', 'quarter', 'neighbourhood'), zoomed(11, 14, 16, 20), C.halo, { minzoom: 11.5, maxzoom: 17, layout: PLAIN }),
    label('village', 'place', is('village', 'hamlet'), 15, C.halo, { minzoom: 11, layout: PLAIN }),
    label('town', 'place', is('town'), zoomed(8, 17, 13, 32), C.halo, { minzoom: 8, maxzoom: 15 }),
    label('city-name', 'place', is('city'), zoomed(4, 16, 10, 40), C.halo, { minzoom: 4, maxzoom: 13 }),
    { ...label('country', 'place', is('country'), zoomed(1, 12, 6, 34), C.halo, { maxzoom: 7, layout: { ...PLAIN, 'text-transform': 'uppercase', 'text-letter-spacing': 0.35 } }), paint: { 'text-color': '#fff' } },
  ],
} as unknown as StyleSpecification }
