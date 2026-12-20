import { boundsOf, legPath, unwrap } from '../geo/geo'
import { useEffect, useState } from 'react'
import type { Trip } from '../model/types'

/** Miniatura com o mapa de verdade; o desenho simples aparece enquanto ela carrega. */
export function TripThumb({ trip }: { trip: Trip }) {
  const [url, setUrl] = useState<string>()
  useEffect(() => {
    let alive = true
    let made: string | undefined
    import('../map/snapshot')
      .then(({ tripSnapshot }) => tripSnapshot(trip))
      .then((u) => {
        made = u
        if (alive) setUrl(u)
        else if (u) URL.revokeObjectURL(u)
      })
      .catch(() => {})
    return () => {
      alive = false
      if (made) URL.revokeObjectURL(made)
    }
  }, [trip])
  if (url) return <img src={url} alt="" width={640} height={360} />
  return <SketchThumb trip={trip} />
}

/** Miniatura leve do roteiro, sem carregar o mapa. */
function SketchThumb({ trip }: { trip: Trip }) {
  const W = 320
  const H = 180
  const coords = unwrap(trip.stops.map((s) => s.coord))
  if (!coords.length)
    return (
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-hidden="true">
        <rect width={W} height={H} fill="#CFEAEC" />
      </svg>
    )
  const paths = coords.slice(1).map((c, i) => legPath(coords[i], c, trip.legs[i]?.transport ?? 'plane', trip.legs[i]))
  const b = boundsOf(paths.length ? paths.flat() : coords)
  const pad = 26
  const sx = (W - pad * 2) / Math.max(0.01, b.maxLng - b.minLng)
  const sy = (H - pad * 2) / Math.max(0.01, b.maxLat - b.minLat)
  const s = Math.min(sx, sy)
  const ox = (W - (b.maxLng - b.minLng) * s) / 2
  const oy = (H - (b.maxLat - b.minLat) * s) / 2
  const P = ([x, y]: [number, number]) => `${(ox + (x - b.minLng) * s).toFixed(1)},${(oy + (b.maxLat - y) * s).toFixed(1)}`
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-hidden="true">
      <rect width={W} height={H} fill="#CFEAEC" />
      <circle cx={W - 30} cy={30} r={14} fill="#FFC145" opacity={0.9} />
      {paths.map((p, i) => (
        <polyline key={i} points={p.map(P).join(' ')} fill="none" stroke={trip.style.routeColor} strokeWidth={3} strokeLinecap="round" strokeDasharray="6 6" />
      ))}
      {coords.map((c, i) => {
        const [x, y] = P(c).split(',').map(Number)
        return <circle key={i} cx={x} cy={y} r={5} fill="#0E7C86" stroke="#fff" strokeWidth={2} />
      })}
    </svg>
  )
}
