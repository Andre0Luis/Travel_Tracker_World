import { useEffect, useRef } from 'react'
import { Marker, NavigationControl, type GeoJSONSource, type Map as MLMap } from 'maplibre-gl'
import { bendFromHandle, bendHandle, boundsOf, legPath, unwrap } from '../geo/geo'
import { roadProfile } from '../geo/roads'
import { createMap } from '../map/stage'
import { MAP_STYLES } from '../map/styles'
import type { LngLat, Trip } from '../model/types'

/** Trechos desenhados como curva (sem estrada real), onde a alça de curvatura aparece. */
export function curvedLeg(trip: Trip, i: number): boolean {
  const l = trip.legs[i]
  if (!l) return false
  return !roadProfile(l.transport) || !!l.straight
}

function toGeo(trip: Trip) {
  const coords = unwrap(trip.stops.map((s) => s.coord))
  const lines = coords.slice(1).map((c, i) => ({
    type: 'Feature' as const,
    properties: {},
    geometry: { type: 'LineString' as const, coordinates: legPath(coords[i], c, trip.legs[i]?.transport ?? 'plane', trip.legs[i]) },
  }))
  const points = coords.map((c, i) => ({
    type: 'Feature' as const,
    properties: { n: String(i + 1), name: trip.stops[i].name, m: trip.stops[i].kind === 'mountain' ? 1 : 0 },
    geometry: { type: 'Point' as const, coordinates: c },
  }))
  return {
    lines: { type: 'FeatureCollection' as const, features: lines },
    points: { type: 'FeatureCollection' as const, features: points },
    all: lines.length ? lines.flatMap((l) => l.geometry.coordinates) : coords,
  }
}

/** Mapa interativo do editor: mostra as paradas e a rota estática. */
export function EditorMap({ trip, onBend }: { trip: Trip; onBend?: (leg: number, bend: number) => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const mapRef = useRef<MLMap | null>(null)
  const tripRef = useRef(trip)
  tripRef.current = trip
  const onBendRef = useRef(onBend)
  onBendRef.current = onBend
  const handles = useRef<Marker[]>([])
  const dragging = useRef(false)

  useEffect(() => {
    if (!ref.current) return
    const map = createMap({
      container: ref.current,
      styleUrl: MAP_STYLES[trip.style.map]?.url ?? MAP_STYLES.light.url,
      camera: { center: trip.stops[0]?.coord ?? [-30, 15], zoom: trip.stops.length ? 4 : 1.2 },
      interactive: true,
    })
    map.addControl(new NavigationControl({ showCompass: false }), 'top-right')
    mapRef.current = map
    const setup = () => {
      if (map.getSource('route')) return
      const g = toGeo(tripRef.current)
      map.addSource('route', { type: 'geojson', data: g.lines })
      map.addSource('stops', { type: 'geojson', data: g.points })
      map.addLayer({
        id: 'route',
        type: 'line',
        source: 'route',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': tripRef.current.style.routeColor, 'line-width': 3.5, 'line-dasharray': [1.5, 1.5] },
      })
      map.addLayer({
        id: 'stops',
        type: 'circle',
        source: 'stops',
        paint: { 'circle-radius': 10, 'circle-color': ['case', ['==', ['get', 'm'], 1], '#C2410C', '#0E7C86'], 'circle-stroke-color': '#fff', 'circle-stroke-width': 2.5 },
      })
      if (map.getStyle().glyphs)
        map.addLayer({
          id: 'stops-n',
          type: 'symbol',
          source: 'stops',
          layout: { 'text-field': ['get', 'n'], 'text-size': 11, 'text-font': ['Noto Sans Bold'], 'text-allow-overlap': true },
          paint: { 'text-color': '#fff' },
        })
      fit(map, g.all, false)
    }
    map.on('style.load', setup)
    return () => {
      map.remove()
      mapRef.current = null
    }
    // Mapa criado uma vez; mudanças de viagem atualizam as fontes abaixo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const key = JSON.stringify([trip.stops.map((s) => s.coord), trip.legs.map((l) => [l.transport, l.straight, l.route?.key, l.bend])])
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    const g = toGeo(trip)
    const r = map.getSource('route') as GeoJSONSource | undefined
    const s = map.getSource('stops') as GeoJSONSource | undefined
    if (!r || !s) return
    r.setData(g.lines)
    s.setData(g.points)
    fit(map, g.all, true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  // Alças de curvatura: um ponto no meio de cada trecho curvo, que dá para arrastar.
  const handleKey = JSON.stringify([key, trip.legs.map((l) => l.bend)])
  useEffect(() => {
    const map = mapRef.current
    if (!map || !onBendRef.current || dragging.current) return
    for (const h of handles.current) h.remove()
    handles.current = []
    const coords = unwrap(trip.stops.map((s) => s.coord))
    coords.slice(1).forEach((b, i) => {
      if (!curvedLeg(trip, i)) return
      const a = coords[i]
      const transport = trip.legs[i].transport
      const el = document.createElement('div')
      el.className = 'bend-handle'
      el.title = trip.stops[i].name + ' → ' + trip.stops[i + 1].name
      const m = new Marker({ element: el, draggable: true }).setLngLat(bendHandle(a, b, transport, trip.legs[i])).addTo(map)
      const live = () => {
        const ll = m.getLngLat()
        const bend = bendFromHandle(a, b, transport, [ll.lng, ll.lat] as LngLat)
        const t = tripRef.current
        const legs = t.legs.map((l, j) => (j === i ? { ...l, bend } : l))
        ;(map.getSource('route') as GeoJSONSource | undefined)?.setData(toGeo({ ...t, legs }).lines)
        return bend
      }
      m.on('dragstart', () => (dragging.current = true))
      m.on('drag', live)
      m.on('dragend', () => {
        dragging.current = false
        const bend = live()
        m.setLngLat(bendHandle(a, b, transport, { ...trip.legs[i], bend }))
        onBendRef.current?.(i, bend)
      })
      handles.current.push(m)
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [handleKey])

  useEffect(() => {
    const map = mapRef.current
    if (map?.getLayer('route')) map.setPaintProperty('route', 'line-color', trip.style.routeColor)
  }, [trip.style.routeColor])

  return <div ref={ref} />
}

function fit(map: MLMap, pts: [number, number][], animate: boolean) {
  if (!pts.length) return
  if (pts.length === 1) {
    map.easeTo({ center: pts[0], zoom: 6, duration: animate ? 600 : 0 })
    return
  }
  const b = boundsOf(pts)
  map.fitBounds(
    [
      [b.minLng, b.minLat],
      [b.maxLng, b.maxLat],
    ],
    { padding: 48, maxZoom: 9, duration: animate ? 700 : 0 },
  )
}
