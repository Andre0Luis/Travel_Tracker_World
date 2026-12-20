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
  trash: 'M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6',
  copy: 'M8 8h12v12H8zM4 16V4h12',
  edit: 'M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z',
  play: 'M7 4v16l13-8z',
  pause: 'M7 4h4v16H7zM14 4h4v16h-4z',
  restart: 'M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5',
  image: 'M4 4h16v16H4zM4 16l5-5 4 4 3-3 4 4M15 9.5a1.5 1.5 0 1 0 0-.01',
  download: 'M12 3v12M7 10l5 5 5-5M4 20h16',
  share: 'M12 3v13M7 8l5-5 5 5M5 14v6h14v-6',
  upload: 'M12 21V9M7 14l5-5 5 5M4 4h16',
  globe: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM2 12h20M12 2c3 3 4 6.5 4 10s-1 7-4 10c-3-3-4-6.5-4-10s1-7 4-10z',
  plus: 'M12 5v14M5 12h14',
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
