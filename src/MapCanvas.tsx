'use client'
import { AttributionControl, Map, Marker, setWorkerUrl, type MapOptions, type PositionAnchor, type StyleSpecification } from 'maplibre-gl'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import type { IconName } from './icons'
import { tr } from './lang'
import type { LngLat } from './logic'
import { poiTile, TILE_SCALE } from './poiTile'
import { tell } from './store'

// Next pakuje pliki po swojemu i mapa sama nie znalazłaby swojego skryptu do rysowania w tle.
if (typeof window !== 'undefined') setWorkerUrl(new URL('maplibre-gl/dist/maplibre-gl-worker.mjs', import.meta.url).href)

/** Sama mapa. `options` liczą się tylko przy starcie, a `style` można zmieniać. */
export function MapCanvas({ style, options, children }: { style: StyleSpecification; options: Omit<MapOptions, 'container' | 'style'>; children: (map: Map) => ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  const start = useRef(options)
  const [map, setMap] = useState<Map>()
  useEffect(() => {
    let made: Map
    try {
      made = new Map({ ...start.current, container: box.current!, attributionControl: false })
    } catch {
      tell(tr('Mapa nie działa w tej przeglądarce'), tr('Włącz akcelerację grafiki (WebGL) albo otwórz stronę w innej przeglądarce. Zadania działają bez mapy.'))
      return
    }
    made.addControl(new AttributionControl({ compact: true }), 'top-left')
    made.setMissingStyleImageResolver((id) => { made.addImage(id, poiTile(id as IconName), { pixelRatio: TILE_SCALE }) })
    setMap(made)
    return () => { setMap(undefined); made.remove() }
  }, [])
  useEffect(() => { map?.setStyle(style) }, [map, style])
  return <><div ref={box} className="!absolute inset-0" />{map && children(map)}</>
}

/** Element strony przypięty do miejsca na mapie. Klikalne są tylko części z pointer-events-auto, żeby puste miejsce nie zasłaniało sąsiadów. */
export function MapMark({ map, at: [lng, lat], anchor = 'center', y = 0, z = 0, children }: { map: Map; at: LngLat; anchor?: PositionAnchor; y?: number; z?: number; children: ReactNode }) {
  const [box] = useState(() => { const box = document.createElement('div'); box.style.pointerEvents = 'none'; return box })
  useEffect(() => {
    const marker = new Marker({ element: box, anchor, offset: [0, y] }).setLngLat([lng, lat]).addTo(map)
    return () => { marker.remove() }
  }, [map, box, lng, lat, anchor, y])
  useEffect(() => { box.style.setProperty('z-index', String(z)) }, [box, z])
  return createPortal(children, box)
}
