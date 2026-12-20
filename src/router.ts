import { useEffect, useState } from 'react'

export type Route =
  | { name: 'home' }
  | { name: 'import' }
  | { name: 'about' }
  | { name: 'help' }
  | { name: 'donate' }
  | { name: 'account' }
  | { name: 'admin' }
  | { name: 'create'; query: string }
  | { name: 'peaks' }
  | { name: 'worldmap' }
  | { name: 'editor'; id: string; sheet?: 'preview' | 'export' }

export function parseHash(hash: string): Route {
  const raw = hash.replace(/^#\/?/, '')
  const qi = raw.indexOf('?')
  const path = qi >= 0 ? raw.slice(0, qi) : raw
  const parts = path.split('/').filter(Boolean)
  if (parts[0] === 'criar' || parts[0] === 'create') return { name: 'create', query: qi >= 0 ? raw.slice(qi + 1) : '' }
  if (parts[0] === 'peaks') return { name: 'peaks' }
  if (parts[0] === 'map') return { name: 'worldmap' }
  if (parts[0] === 'import') return { name: 'import' }
  if (parts[0] === 'about') return { name: 'about' }
  if (parts[0] === 'doar' || parts[0] === 'donate') return { name: 'donate' }
  if (parts[0] === 'ajuda' || parts[0] === 'help') return { name: 'help' }
  if (parts[0] === 'account') return { name: 'account' }
  if (parts[0] === 'admin') return { name: 'admin' }
  if (parts[0] === 'trip' && parts[1]) {
    const sheet = parts[2] === 'preview' || parts[2] === 'export' ? parts[2] : undefined
    return { name: 'editor', id: decodeURIComponent(parts[1]), sheet }
  }
  return { name: 'home' }
}

export function href(r: Route): string {
  switch (r.name) {
    case 'home':
      return '#/'
    case 'import':
      return '#/import'
    case 'about':
      return '#/about'
    case 'help':
      return '#/ajuda'
    case 'donate':
      return '#/doar'
    case 'account':
      return '#/account'
    case 'admin':
      return '#/admin'
    case 'create':
      return `#/criar${r.query ? '?' + r.query : ''}`
    case 'peaks':
      return '#/peaks'
    case 'worldmap':
      return '#/map'
    case 'editor':
      return `#/trip/${encodeURIComponent(r.id)}${r.sheet ? '/' + r.sheet : ''}`
  }
}

export function go(r: Route, replace = false) {
  const h = href(r)
  if (replace) history.replaceState(null, '', h)
  else location.hash = h
  if (replace) window.dispatchEvent(new HashChangeEvent('hashchange'))
}

export function useRoute(): Route {
  const [route, setRoute] = useState(() => parseHash(location.hash))
  useEffect(() => {
    const on = () => setRoute(parseHash(location.hash))
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  return route
}
