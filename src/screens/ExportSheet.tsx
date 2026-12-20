import { trackExport } from '../cloud/stats'
import { useEffect, useRef, useState } from 'react'
import { useI18n } from '../i18n'
import type { Trip } from '../model/types'
import { exportVideo, hasMediaRecorder, hasWebCodecs, outputSize, type ExportResult, type Resolution } from '../export/exportVideo'
import { Icon } from '../components/Icons'

type State = { k: 'idle' } | { k: 'running'; p: number } | { k: 'done'; result: ExportResult; url: string; file: File } | { k: 'error'; msg: string }

function fileName(trip: Trip, ext: string) {
  const base = trip.title
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .toLowerCase()
  return `${base || 'travel-tracker-world'}.${ext}`
}

export default function ExportSheet({ trip, onClose }: { trip: Trip; onClose: () => void }) {
  const { t, locale } = useI18n()
  const webcodecs = hasWebCodecs()
  const supported = webcodecs || hasMediaRecorder()
  const [resolution, setResolution] = useState<Resolution>('1080p')
  const [state, setState] = useState<State>({ k: 'idle' })
  const abortRef = useRef<AbortController | null>(null)

  useEffect(
    () => () => {
      abortRef.current?.abort()
    },
    [],
  )
  useEffect(() => {
    if (state.k === 'done') return () => URL.revokeObjectURL(state.url)
  }, [state])

  const start = async () => {
    const ctrl = new AbortController()
    abortRef.current = ctrl
    setState({ k: 'running', p: 0 })
    // Pode sair da tela: avisamos com uma notificação quando o vídeo ficar pronto.
    if ('Notification' in window && Notification.permission === 'default') void Notification.requestPermission().catch(() => {})
    const lock = await (navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } }).wakeLock
      ?.request('screen')
      .catch(() => null)
    const baseTitle = document.title
    let lastPct = -1
    const progress = (p: number) => {
      setState({ k: 'running', p })
      const pct = Math.floor(p * 100)
      if (pct !== lastPct) {
        lastPct = pct
        document.title = `(${pct}%) ${baseTitle}`
      }
    }
    try {
      const result = await exportVideo(trip, {
        resolution,
        fps: 30,
        locale,
        signal: ctrl.signal,
        onProgress: progress,
      })
      const file = new File([result.blob], fileName(trip, result.ext), { type: result.blob.type })
      setState({ k: 'done', result, url: URL.createObjectURL(result.blob), file })
      trackExport(trip)
      notifyDone(t('export.notify.title'), t('export.notify.body', { title: trip.title }))
    } catch (e) {
      if ((e as Error).name === 'AbortError') setState({ k: 'idle' })
      else setState({ k: 'error', msg: (e as Error).message || String(e) })
    } finally {
      document.title = baseTitle
      void lock?.release().catch(() => {})
    }
  }

  const share = async (file: File) => {
    try {
      await navigator.share({ files: [file], title: trip.title })
    } catch {
      /* a pessoa cancelou */
    }
  }
  const download = (url: string, name: string) => {
    const a = document.createElement('a')
    a.href = url
    a.download = name
    a.click()
  }

  const size = outputSize(trip, resolution)
  const canShare = (f: File) => typeof navigator.canShare === 'function' && navigator.canShare({ files: [f] })

  return (
    <div className="sheet" role="dialog" aria-label={t('export.title')} style={{ gridTemplateRows: 'auto 1fr' }}>
      <header className="topbar">
        <button
          className="btn btn-ghost back-btn"
          onClick={() => {
            abortRef.current?.abort()
            onClose()
          }}
          aria-label={t('editor.back')}
        >
          <Icon name="back" />
          <span className="back-label">{t('editor.back')}</span>
        </button>
        <h2 style={{ fontSize: 18 }}>{t('export.title')}</h2>
      </header>
      <div style={{ overflowY: 'auto' }}>
        <div className="export-panel">
          {!supported && <p>{t('export.unsupported')}</p>}
          {supported && !webcodecs && (
            <p className="banner" style={{ borderRadius: 12 }}>
              {t('export.fallback')}
            </p>
          )}

          {supported && (state.k === 'idle' || state.k === 'error') && (
            <>
              {webcodecs && (
                <>
                  <div>
                    <span className="field-label">{t('export.resolution')}</span>
                    <div className="chip-row">
                      {(['720p', '1080p', '2k'] as Resolution[]).map((r) => (
                        <button
                          key={r}
                          className="chip"
                          aria-pressed={resolution === r}
                          onClick={() => setResolution(r)}
                          data-tip={t(r === '2k' ? 'tip.res.2k' : r === '720p' ? 'tip.res.720p' : 'tip.res.1080p')}
                        >
                          {r === '2k' ? '2K' : r === '720p' ? `⚡ ${t('export.fast')}` : '1080p'} · {outputSize(trip, r).W}×{outputSize(trip, r).H}
                        </button>
                      ))}
                    </div>
                  </div>
                </>
              )}
              {state.k === 'error' && <p style={{ color: 'var(--danger)' }}>{t('export.error', { msg: state.msg })}</p>}
              <button className="btn btn-primary" onClick={start}>
                {t('export.start')} · {size.W}×{size.H}
              </button>
            </>
          )}

          {state.k === 'running' && (
            <>
              <p style={{ fontWeight: 600 }}>{t('export.progress', { p: Math.round(state.p * 100) })}</p>
              <div className="progress">
                <div style={{ width: `${state.p * 100}%` }} />
              </div>
              <p className="muted small">{t('export.progress.hint')}</p>
              <button className="btn" onClick={() => abortRef.current?.abort()}>
                {t('export.cancel')}
              </button>
            </>
          )}

          {state.k === 'done' && (
            <>
              <p style={{ fontWeight: 700, fontFamily: 'var(--font-display)', fontSize: 20 }}>{t('export.done')}</p>
              <video src={state.url} controls playsInline autoPlay muted loop />
              {state.result.ext === 'webm' && <p className="muted small">{t('export.webm')}</p>}
              <div className="chip-row">
                {canShare(state.file) && (
                  <button className="btn btn-primary" onClick={() => share(state.file)}>
                    <Icon name="share" /> {t('export.share')}
                  </button>
                )}
                <button className="btn" onClick={() => download(state.url, state.file.name)}>
                  <Icon name="download" /> {t('export.download')}
                </button>
                <button className="btn btn-ghost" onClick={() => setState({ k: 'idle' })}>
                  {t('export.again')}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

/** Avisa que o vídeo ficou pronto quando a pessoa está em outra aba ou app. */
function notifyDone(title: string, body: string) {
  if (!document.hidden || !('Notification' in window) || Notification.permission !== 'granted') return
  const opts = { body, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', tag: 'ttw-export' }
  // No celular a notificação precisa sair pelo service worker.
  navigator.serviceWorker
    ?.getRegistration()
    .then(async (reg) => {
      if (reg) await reg.showNotification(title, opts)
      else new Notification(title, opts)
    })
    .catch(() => {
      try {
        new Notification(title, opts)
      } catch {
        /* sem notificação */
      }
    })
}
