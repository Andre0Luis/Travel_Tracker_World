import type { Transport } from '../model/types'

/**
 * Veículos isométricos (arte do Gemini): "frente" olha para baixo à esquerda (sudoeste da tela),
 * "trás" olha para cima à direita (nordeste). Espelhando os dois temos as 4 diagonais.
 * O movimento (balanço, sombra, altura do avião) é feito no código.
 */
const FILES: Record<Transport, { front: string[]; back: string[] }> = {
  plane: { front: ['aviao-movimento-1', 'aviao-movimento-2', 'aviao-movimento-3'], back: ['aviao-tras'] },
  car: { front: ['carro-movimento-1', 'carro-movimento-2', 'carro-movimento-3'], back: ['carro-tras'] },
  van: { front: ['van-movimento-1', 'van-movimento-2', 'van-movimento-3'], back: ['van-tras'] },
  bus: { front: ['onibus-movimento-1', 'onibus-movimento-2', 'onibus-movimento-3'], back: ['onibus-tras'] },
  boat: { front: ['barco-movimento-1', 'barco-movimento-2', 'barco-movimento-3'], back: ['barco-tras'] },
  bike: { front: ['bicicleta-pedal-1', 'bicicleta-pedal-2', 'bicicleta-pedal-3'], back: ['bicicleta-tras'] },
  walk: { front: ['pedestre-passos-1', 'pedestre-passos-2', 'pedestre-passos-3'], back: ['pedestre-tras'] },
  // A vista de trás do trem ainda vai chegar; até lá o trem usa a de frente espelhada.
  train: { front: ['trem-1', 'trem-2', 'trem-3'], back: [] },
}

export interface VehicleSprites {
  front: HTMLImageElement[]
  back: HTMLImageElement[]
}

export type SpriteSet = Partial<Record<Transport, VehicleSprites>>

const cache = new Map<string, Promise<HTMLImageElement>>()

function loadImage(src: string): Promise<HTMLImageElement> {
  let p = cache.get(src)
  if (!p) {
    p = new Promise((resolve, reject) => {
      const img = new Image()
      img.decoding = 'async'
      img.onload = () => resolve(img)
      img.onerror = () => reject(new Error('image ' + src))
      img.src = src
    })
    cache.set(src, p)
  }
  return p
}

const url = (name: string) => `${import.meta.env.BASE_URL}vehicles/${name}.webp`

export async function loadSprites(transports: Iterable<Transport>): Promise<SpriteSet> {
  const out: SpriteSet = {}
  await Promise.all(
    [...new Set(transports)].map(async (tr) => {
      const f = FILES[tr]
      // Antifrágil: se um quadro falhar, o veículo segue com os que carregaram.
      const settle = (names: string[]) =>
        Promise.allSettled(names.map((n) => loadImage(url(n)))).then((r) =>
          r.flatMap((x) => (x.status === 'fulfilled' ? [x.value] : [])),
        )
      const [front, back] = await Promise.all([settle(f.front), settle(f.back)])
      if (front.length || back.length) out[tr] = { front, back }
    }),
  )
  return out
}

export function loadBrandImage(name: 'marca-dagua-branca' | 'marca-dagua-azul'): Promise<HTMLImageElement> {
  return loadImage(`${import.meta.env.BASE_URL}brand/${name}.png`)
}
