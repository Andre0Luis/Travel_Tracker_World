import { useEffect, useRef } from 'react'
import { NavigationControl, type GeoJSONSource, type Map as MLMap } from 'maplibre-gl'
import { boundsOf, legPath, unwrap } from '../geo/geo'
import { createMap } from '../map/stage'
import { MAP_STYLES } from '../map/styles'
import type { Trip } from '../model/types'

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
export function EditorMap({ trip }: { trip: Trip }) {
  const ref = useRef<HTMLDivElement>(null)
  const mapRef = useRef<MLMap | null>(null)
  const tripRef = useRef(trip)
  tripRef.current = trip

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

  const key = JSON.stringify([trip.stops.map((s) => s.coord), trip.legs.map((l) => [l.transport, l.straight, l.route?.key])])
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
