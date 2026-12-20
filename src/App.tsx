import { lazy, Suspense, useEffect, useState } from 'react'
import { useI18n } from './i18n'
import { useRoute } from './router'
import Home from './screens/Home'

const Editor = lazy(() => import('./screens/Editor'))
const Import = lazy(() => import('./screens/Import'))
const About = lazy(() => import('./screens/About'))
const Account = lazy(() => import('./screens/Account'))
const Admin = lazy(() => import('./screens/Admin'))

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
        {route.name === 'account' && <Account />}
        {route.name === 'admin' && <Admin />}
        {route.name === 'editor' && <Editor key={route.id} id={route.id} sheet={route.sheet} />}
      </Suspense>
    </>
  )
}
