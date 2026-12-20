import type { Transport } from '../model/types'
import plane from '../assets/transport/aviao.svg?raw'
import car from '../assets/transport/carro.svg?raw'
import van from '../assets/transport/van.svg?raw'
import train from '../assets/transport/trem.svg?raw'
import bus from '../assets/transport/onibus.svg?raw'
import boat from '../assets/transport/barco.svg?raw'
import bike from '../assets/transport/bicicleta.svg?raw'
import walk from '../assets/transport/pedestre.svg?raw'

// Ícones de transporte da interface: Lucide (ISC), ver assets/transport/LICENSE-lucide.txt.
const RAW: Record<Transport, string> = { plane, car, van, train, bus, boat, bike, walk }

export function TransportIcon({ t, className = 'icon' }: { t: Transport; className?: string }) {
  return <span className={className} aria-hidden="true" dangerouslySetInnerHTML={{ __html: RAW[t] }} />
}

const PATHS: Record<string, string> = {
  back: 'M15 18l-6-6 6-6',
  up: 'M18 15l-6-6-6 6',
  down: 'M6 9l6 6 6-6',
  close: 'M18 6 6 18M6 6l12 12',
  volume: 'M11 5 6 9H2v6h4l5 4zM15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14',
  volumeOff: 'M11 5 6 9H2v6h4l5 4zM22 9l-6 6M16 9l6 6',
  music: 'M9 18V5l12-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM21 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z',
  message: 'M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z',
  trash: 'M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6',
  copy: 'M8 8h12v12H8zM4 16V4h12',
  edit: 'M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z',
  play: 'M7 4v16l13-8z',
  pause: 'M7 4h4v16H7zM14 4h4v16h-4z',
  restart: 'M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5',
  calendar: 'M4 5h16v16H4zM4 10h16M8 3v4M16 3v4',
  image: 'M4 4h16v16H4zM4 16l5-5 4 4 3-3 4 4M15 9.5a1.5 1.5 0 1 0 0-.01',
  download: 'M12 3v12M7 10l5 5 5-5M4 20h16',
  share: 'M12 3v13M7 8l5-5 5 5M5 14v6h14v-6',
  upload: 'M12 21V9M7 14l5-5 5 5M4 4h16',
  globe: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM2 12h20M12 2c3 3 4 6.5 4 10s-1 7-4 10c-3-3-4-6.5-4-10s1-7 4-10z',
  plus: 'M12 5v14M5 12h14',
  mountain: 'M3 20 9.5 8l3.5 6 2-3 6 9zM8 11.5l1.5 1.5 1.5-1.5',
  route: 'M6 19a2 2 0 1 0 0-.01M18 5a2 2 0 1 0 0-.01M6 17V12a3 3 0 0 1 3-3h6a3 3 0 0 0 3-3',
  info: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM12 16v-4M12 8h.01',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0',
  filter: 'M3 5h18l-7 8v6l-4-2v-4z',
  chart: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  logout: 'M15 4h4v16h-4M10 17l5-5-5-5M15 12H3',
  sparkles: 'M12 3l1.8 4.6L18.5 9.5l-4.7 1.9L12 16l-1.8-4.6L5.5 9.5l4.7-1.9zM19 15l.8 2.2 2.2.8-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z',
  heart: 'M12 20s-7-4.4-9.3-8.6C1.2 8.6 2.8 5 6.3 5c2 0 3.3 1.1 4 2.2h3.4C14.4 6.1 15.7 5 17.7 5c3.5 0 5.1 3.6 3.6 6.4C19 15.6 12 20 12 20z',
  external: 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6',
}

export function Icon({ name, className = 'icon' }: { name: keyof typeof PATHS | string; className?: string }) {
  return (
    <span className={className} aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d={PATHS[name]} />
      </svg>
    </span>
  )
}
