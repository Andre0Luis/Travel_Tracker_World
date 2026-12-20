import { legPath, unwrap, wrapLng } from '../geo/geo'
import type { Trip } from '../model/types'

const esc = (s: string) =>
  s.replace(/[<>&"']/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' })[c]!)

const pt = (lng: number, lat: number) => `lat="${lat.toFixed(6)}" lon="${lng.toFixed(6)}"`

/**
 * GPX 1.1 da viagem: as paradas viram waypoints (com altitude e data) e cada
 * trecho vira um segmento da trilha, seguindo a estrada quando ela foi calculada.
 * Abre no Strava, Wikiloc, Google Earth, Garmin e afins.
 */
export function tripToGpx(trip: Trip): string {
  const coords = unwrap(trip.stops.map((s) => s.coord))
  const wpts = trip.stops
    .map((s) => {
      const [lng, lat] = wrapLng(s.coord)
      const parts = [`  <wpt ${pt(lng, lat)}>`]
      if (typeof s.altitude === 'number') parts.push(`    <ele>${s.altitude}</ele>`)
      if (s.date) parts.push(`    <time>${s.date}T12:00:00Z</time>`)
      parts.push(`    <name>${esc(s.name)}</name>`)
      const desc = [s.detail, s.note].filter(Boolean).join(' · ')
      if (desc) parts.push(`    <desc>${esc(desc)}</desc>`)
      if (s.kind === 'mountain') parts.push('    <sym>Summit</sym>')
      parts.push('  </wpt>')
      return parts.join('\n')
    })
    .join('\n')
  const segs = coords
    .slice(1)
    .map((b, i) => {
      const line = legPath(coords[i], b, trip.legs[i]?.transport ?? 'plane', trip.legs[i])
      return '    <trkseg>\n' + line.map((c) => `      <trkpt ${pt(...wrapLng(c))}/>`).join('\n') + '\n    </trkseg>'
    })
    .join('\n')
  return `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="Travel Tracker World" xmlns="http://www.topografix.com/GPX/1/1">
  <metadata>
    <name>${esc(trip.title)}</name>
  </metadata>
${wpts}
  <trk>
    <name>${esc(trip.title)}</name>
${segs}
  </trk>
</gpx>
`
}

export function gpxFileName(trip: Trip): string {
  const slug = trip.title
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .toLowerCase()
  return (slug || 'viagem') + '.gpx'
}
