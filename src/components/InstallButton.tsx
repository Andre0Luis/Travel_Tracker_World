import { useEffect, useState } from 'react'
import { useI18n } from '../i18n'
import { Icon } from './Icons'

interface InstallPrompt extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: string }>
}

let deferred: InstallPrompt | null = null
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault()
  deferred = e as InstallPrompt
  window.dispatchEvent(new Event('ttw-installable'))
})

/** "Instalar app": aparece quando o navegador deixa instalar o site como app. */
export function InstallButton() {
  const { t } = useI18n()
  const [can, setCan] = useState(!!deferred)
  useEffect(() => {
    const on = () => setCan(!!deferred)
    window.addEventListener('ttw-installable', on)
    window.addEventListener('appinstalled', () => setCan(false))
    return () => window.removeEventListener('ttw-installable', on)
  }, [])
  if (!can) return null
  return (
    <button
      className="chip"
      onClick={async () => {
        await deferred?.prompt()
        deferred = null
        setCan(false)
      }}
    >
      <Icon name="download" /> {t('home.install')}
    </button>
  )
}
