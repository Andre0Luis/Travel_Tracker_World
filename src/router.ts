import { useEffect, useState } from 'react'

export type Route =
  | { name: 'home' }
  | { name: 'import' }
  | { name: 'about' }
  | { name: 'account' }
  | { name: 'admin' }
  | { name: 'editor'; id: string; sheet?: 'preview' | 'export' }

export function parseHash(hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean)
  if (parts[0] === 'import') return { name: 'import' }
  if (parts[0] === 'about') return { name: 'about' }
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
    case 'account':
      return '#/account'
    case 'admin':
      return '#/admin'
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
