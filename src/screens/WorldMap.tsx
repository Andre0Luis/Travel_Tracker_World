import { useEffect, useRef, useState } from 'react'
import { NavigationControl } from 'maplibre-gl'
import { useI18n } from '../i18n'
import { href } from '../router'
import { Icon } from '../components/Icons'
import { listTrips } from '../storage/db'
import type { Trip } from '../model/types'
import { boundsOf, legPath, unwrap } from '../geo/geo'
import { createMap } from '../map/stage'
import { MAP_STYLES } from '../map/styles'
import { LoginGate } from '../components/LoginGate'

/** Meu mapa: todos os lugares de todas as viagens, num mapa que dá para mexer. */
export default function WorldMap() {
  const { t } = useI18n()
  return (
    <div className="screen worldmap">
      <header className="topbar">
        <a className="btn btn-ghost back-btn" href={href({ name: 'home' })} aria-label={t('editor.back')}>
          <Icon name="back" />
          <span className="back-label">{t('editor.back')}</span>
        </a>
        <h2 style={{ fontSize: 18 }}>{t('worldmap.title')}</h2>
        <span className="spacer" />
        <span className="small muted hide-sm">{t('worldmap.hint')}</span>
      </header>
      <LoginGate title={t('worldmap.gate.title')} text={t('worldmap.gate.text')}>
        <WorldMapBody />
      </LoginGate>
    </div>
  )
}

function WorldMapBody() {
  const { t } = useI18n()
  const ref = useRef<HTMLDivElement>(null)
  const [trips, setTrips] = useState<Trip[]>()
  useEffect(() => {
    listTrips().then(setTrips).catch(() => setTrips([]))
  }, [])

  useEffect(() => {
    if (!ref.current || !trips) return
    const lines = trips.flatMap((tr) => {
      const c = unwrap(tr.stops.map((s) => s.coord))
      return c.slice(1).map((b, i) => ({
        type: 'Feature' as const,
        properties: { color: tr.style.routeColor },
        geometry: { type: 'LineString' as const, coordinates: legPath(c[i], b, tr.legs[i]?.transport ?? 'plane', tr.legs[i]) },
      }))
    })
    const seen = new Set<string>()
    const points = trips.flatMap((tr) =>
      tr.stops
        .filter((s) => {
          const k = s.name + s.coord.join()
          if (seen.has(k)) return false
          seen.add(k)
          return true
        })
        .map((s) => ({
          type: 'Feature' as const,
          properties: { name: s.name, m: s.kind === 'mountain' ? 1 : 0 },
          geometry: { type: 'Point' as const, coordinates: s.coord },
        })),
    )
    const all = points.map((p) => p.geometry.coordinates as [number, number])
    const map = createMap({
      container: ref.current,
      styleUrl: MAP_STYLES.colorful.url,
      camera: { center: all[0] ?? [-40, -15], zoom: 2 },
      interactive: true,
      relief: true,
    })
    map.addControl(new NavigationControl({ visualizePitch: true }), 'top-right')
    map.on('style.load', () => {
      if (map.getSource('wm-lines')) return
      map.addSource('wm-lines', { type: 'geojson', data: { type: 'FeatureCollection', features: lines } })
      map.addSource('wm-points', { type: 'geojson', data: { type: 'FeatureCollection', features: points } })
      map.addLayer({ id: 'wm-lines', type: 'line', source: 'wm-lines', layout: { 'line-cap': 'round' }, paint: { 'line-color': ['get', 'color'], 'line-width': 3, 'line-opacity': 0.85 } })
      map.addLayer({
        id: 'wm-points',
        type: 'circle',
        source: 'wm-points',
        paint: { 'circle-radius': ['case', ['==', ['get', 'm'], 1], 8, 6], 'circle-color': ['case', ['==', ['get', 'm'], 1], '#C2410C', '#0E7C86'], 'circle-stroke-color': '#fff', 'circle-stroke-width': 2 },
      })
      if (map.getStyle().glyphs)
        map.addLayer({
          id: 'wm-names',
          type: 'symbol',
          source: 'wm-points',
          layout: { 'text-field': ['get', 'name'], 'text-size': 12, 'text-offset': [0, 1.3], 'text-anchor': 'top', 'text-font': ['Noto Sans Bold'] },
          paint: { 'text-color': '#14213D', 'text-halo-color': '#fff', 'text-halo-width': 1.5 },
        })
      if (all.length > 1) {
        const b = boundsOf(all)
        map.fitBounds(
          [
            [b.minLng, b.minLat],
            [b.maxLng, b.maxLat],
          ],
          { padding: 50, maxZoom: 10, animate: false },
        )
      }
    })
    return () => map.remove()
  }, [trips])

  return trips && !trips.length ? <p className="container muted">{t('worldmap.empty')}</p> : <div ref={ref} className="worldmap-map" />
}
