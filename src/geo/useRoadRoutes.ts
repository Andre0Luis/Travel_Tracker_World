import { useEffect, useRef, useState } from 'react'
import type { Trip } from '../model/types'
import { fetchRoad, needsRoad, wantsRoad } from './roads'

export type RoadState = 'idle' | 'loading' | 'ok' | 'fail'

/**
 * Busca a estrada de cada trecho por terra que ainda não tem rota, um de cada
 * vez (o servidor pede no máximo 1 consulta por segundo), e grava no roteiro.
 */
export function useRoadRoutes(trip: Trip | undefined, update: (fn: (tr: Trip) => Trip) => void): Record<string, RoadState> {
  const [state, setState] = useState<Record<string, RoadState>>({})
  const failed = useRef(new Set<string>())
  const busy = useRef(false)
  const [tick, setTick] = useState(0)

  useEffect(() => {
    if (!trip || busy.current) return
    let job: { i: number; key: string } | undefined
    for (let i = 0; i < trip.stops.length - 1; i++) {
      const key = needsRoad(trip.stops[i].coord, trip.stops[i + 1].coord, trip.legs[i])
      if (key && !failed.current.has(key)) {
        job = { i, key }
        break
      }
    }
    if (!job) return
    const { i, key } = job
    const a = trip.stops[i].coord
    const b = trip.stops[i + 1].coord
    const profile = wantsRoad(trip.legs[i])!
    busy.current = true
    setState((s) => ({ ...s, [key]: 'loading' }))
    const ctrl = new AbortController()
    const timeout = setTimeout(() => ctrl.abort(), 20000)
    fetchRoad(a, b, profile, ctrl.signal)
      .catch(() => null)
      .then(async (route) => {
        clearTimeout(timeout)
        if (route) {
          update((tr) => ({
            ...tr,
            legs: tr.legs.map((l, j) =>
              // Só grava se o trecho ainda for o mesmo (o usuário pode ter mudado algo).
              j === i && needsRoad(tr.stops[j].coord, tr.stops[j + 1].coord, l) === key ? { ...l, route } : l,
            ),
          }))
        } else failed.current.add(key)
        setState((s) => ({ ...s, [key]: route ? 'ok' : 'fail' }))
        await new Promise((r) => setTimeout(r, 1100))
        busy.current = false
        setTick((n) => n + 1)
      })
  }, [trip, update, tick])

  return state
}
