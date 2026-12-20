import { trackVisit } from './cloud/stats'
import { lazy, Suspense, useEffect, useState } from 'react'
import { useI18n } from './i18n'
import { useRoute } from './router'
import Home from './screens/Home'
import { Tooltips } from './components/Tooltips'

const Editor = lazy(() => import('./screens/Editor'))
const Import = lazy(() => import('./screens/Import'))
const About = lazy(() => import('./screens/About'))
const Help = lazy(() => import('./screens/Help'))
const Donate = lazy(() => import('./screens/Donate'))
const Account = lazy(() => import('./screens/Account'))
const Admin = lazy(() => import('./screens/Admin'))
const CreateFromLink = lazy(() => import('./screens/CreateFromLink'))
const Peaks = lazy(() => import('./screens/Peaks'))
const WorldMap = lazy(() => import('./screens/WorldMap'))

function useOnline() {
  const [online, setOnline] = useState(navigator.onLine)
  useEffect(() => {
    const on = () => setOnline(navigator.onLine)
    window.addEventListener('online', on)
    window.addEventListener('offline', on)
    return () => {
      window.removeEventListener('online', on)
      window.removeEventListener('offline', on)
    }
  }, [])
  return online
}

export default function App() {
  const route = useRoute()
  const { t } = useI18n()
  const online = useOnline()
  useEffect(() => trackVisit(), [])
  useEffect(() => {
    if (route.name !== 'editor') window.scrollTo(0, 0)
  }, [route.name])
  return (
    <>
      {!online && <div className="banner">{t('app.offline')}</div>}
      <Suspense fallback={null}>
        {route.name === 'home' && <Home />}
        {route.name === 'import' && <Import />}
        {route.name === 'about' && <About />}
        {route.name === 'help' && <Help />}
        {route.name === 'donate' && <Donate />}
        {route.name === 'account' && <Account />}
        {route.name === 'admin' && <Admin />}
        {route.name === 'create' && <CreateFromLink query={route.query} />}
        {route.name === 'peaks' && <Peaks />}
        {route.name === 'worldmap' && <WorldMap />}
        {route.name === 'editor' && <Editor key={route.id} id={route.id} sheet={route.sheet} />}
      </Suspense>
      <Tooltips />
    </>
  )
}
