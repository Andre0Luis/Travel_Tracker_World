import { useEffect, useMemo, useRef, useState } from 'react'
import type { Map as MLMap } from 'maplibre-gl'
import { useI18n } from '../i18n'
import type { Trip } from '../model/types'
import { buildTimeline, type Timeline } from '../anim/timeline'
import { frameAt } from '../anim/frame'
import { drawOverlay, type OverlayEnv } from '../anim/overlay'
import { loadBrandImage, loadSprites, type SpriteSet } from '../anim/sprites'
import { loadTripMedia, mediaKey, type LoadedMedia } from '../anim/media'
import { galleryOf } from '../model/types'
import { ensureFonts } from '../anim/fonts'
import { applyCamera, createMap, projector } from '../map/stage'
import { MAP_STYLES } from '../map/styles'
import { Icon } from './Icons'
import { MusicPlayer, renderMusic } from '../audio/music'
import { musicOf } from '../model/types'

const ASPECTS = { '9:16': 9 / 16, '1:1': 1 } as const

/** Mede o maior retângulo com a proporção pedida que cabe no elemento pai. */
function useFit(ref: React.RefObject<HTMLElement | null>, ratio: number) {
  const [size, setSize] = useState({ w: 0, h: 0 })
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(() => {
      const r = el.getBoundingClientRect()
      const aw = r.width - 24
      const ah = r.height - 24
      const w = Math.max(100, Math.min(aw, ah * ratio))
      setSize({ w: Math.floor(w), h: Math.floor(w / ratio) })
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [ref, ratio])
  return size
}

export function Player({ trip }: { trip: Trip }) {
  const { t, locale } = useI18n()
  const wrapRef = useRef<HTMLDivElement>(null)
  const mapEl = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const mapRef = useRef<MLMap | null>(null)
  const ratio = ASPECTS[trip.style.aspect]
  const size = useFit(wrapRef, ratio)
  const [playing, setPlaying] = useState(true)
  const [time, setTime] = useState(0)
  const timeRef = useRef(0)
  const playingRef = useRef(true)
  playingRef.current = playing
  const [sprites, setSprites] = useState<SpriteSet>({})
  const [watermarks, setWatermarks] = useState<{ light?: HTMLImageElement; dark?: HTMLImageElement }>({})
  const mediaRef = useRef<LoadedMedia | null>(null)
  const [mediaVersion, setMediaVersion] = useState(0)
  const musicRef = useRef<MusicPlayer | null>(null)
  const [muted, setMuted] = useState(() => localStorage.getItem('ttw.muted') === '1')

  const tl: Timeline | null = useMemo(
    () => (size.w ? buildTimeline(trip, { w: size.w, h: size.h }) : null),
    // Só o que muda a animação.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [size.w, size.h, JSON.stringify([trip.title, trip.stops, trip.legs, trip.style.speed])],
  )

  // Música de fundo da prévia (gerada no aparelho, acompanha o tempo da animação).
  const musicId = musicOf(trip.style)
  const tlDuration = tl?.duration ?? 0
  useEffect(() => {
    const mp = (musicRef.current ??= new MusicPlayer())
    mp.stop()
    mp.buffer = null
    if (!tlDuration || musicId === 'none') return
    let alive = true
    renderMusic(musicId, tlDuration, 44100)
      .then((b) => {
        if (alive) mp.buffer = b
      })
      .catch(() => {})
    return () => {
      alive = false
    }
  }, [musicId, tlDuration])
  useEffect(() => {
    if (musicRef.current) musicRef.current.muted = muted
    localStorage.setItem('ttw.muted', muted ? '1' : '0')
  }, [muted])
  useEffect(() => {
    // O navegador só libera o som depois de um toque.
    const unlock = () => musicRef.current?.unlock()
    window.addEventListener('pointerdown', unlock)
    window.addEventListener('keydown', unlock)
    return () => {
      window.removeEventListener('pointerdown', unlock)
      window.removeEventListener('keydown', unlock)
      musicRef.current?.close()
      musicRef.current = null
    }
  }, [])
  const tlRef = useRef(tl)
  tlRef.current = tl

  useEffect(() => {
    ensureFonts()
    loadSprites(trip.legs.map((l) => l.transport)).then(setSprites)
    Promise.allSettled([loadBrandImage('marca-dagua-azul'), loadBrandImage('marca-dagua-branca')]).then(([a, b]) =>
      setWatermarks({ light: a.status === 'fulfilled' ? a.value : undefined, dark: b.status === 'fulfilled' ? b.value : undefined }),
    )
  }, [trip.legs])

  const mediaSig = trip.stops.map((s) => galleryOf(s).map((m) => m.blobId).join(',')).join('|')
  useEffect(() => {
    let alive = true
    loadTripMedia(trip).then((m) => {
      if (!alive) return m.dispose()
      mediaRef.current?.dispose()
      mediaRef.current = m
      setMediaVersion((v) => v + 1)
    })
    return () => {
      alive = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mediaSig])
  useEffect(() => () => mediaRef.current?.dispose(), [])

  // Mapa: recriado quando muda o estilo.
  const styleDef = MAP_STYLES[trip.style.map] ?? MAP_STYLES.light
  useEffect(() => {
    if (!mapEl.current || !size.w || !tlRef.current) return
    const st = frameAt(tlRef.current, timeRef.current)
    const map = createMap({ container: mapEl.current, styleUrl: styleDef.url, camera: st.camera, interactive: false, relief: trip.style.relief !== false })
    mapRef.current = map
    return () => {
      map.remove()
      mapRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [styleDef.url, size.w > 0, trip.style.relief])

  useEffect(() => {
    mapRef.current?.resize()
  }, [size.w, size.h])

  // Laço de animação.
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || !size.w) return
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    canvas.width = Math.round(size.w * dpr)
    canvas.height = Math.round(size.h * dpr)
    const ctx = canvas.getContext('2d')!
    let raf = 0
    let last = performance.now()
    let lastUi = 0
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick)
      const tl = tlRef.current
      const map = mapRef.current
      if (!tl || !map) return
      const dt = Math.min(0.1, (now - last) / 1000)
      last = now
      if (playingRef.current) {
        timeRef.current += dt
        if (timeRef.current > tl.duration + 1.2) timeRef.current = 0
      }
      const st = frameAt(tl, timeRef.current)
      musicRef.current?.sync(playingRef.current && document.visibilityState === 'visible', timeRef.current)
      applyCamera(map, st.camera)
      const media = mediaRef.current?.sources ?? new Map()
      // Vídeo da parada em destaque toca junto com a animação.
      const slide = st.focus?.slide
      const activeKey = slide ? mediaKey(st.focus!.index, slide.item) : ''
      for (const [k, src] of media) {
        if (!(src.el instanceof HTMLVideoElement)) continue
        const v = src.el
        if (k === activeKey && playingRef.current) {
          const want = Math.min(slide!.local, (v.duration || 10) - 0.05)
          if (Math.abs(v.currentTime - want) > 0.35) v.currentTime = want
          if (v.paused) v.play().catch(() => {})
        } else if (!v.paused) v.pause()
      }
      const env: OverlayEnv = {
        w: size.w,
        h: size.h,
        project: projector(map),
        sprites,
        watermark: styleDef.dark ? watermarks.dark : watermarks.light,
        media,
        routeColor: trip.style.routeColor,
        dark: styleDef.dark,
        locale,
        aiBy: trip.style.hideAiCredit ? undefined : trip.aiBy,
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, size.w, size.h)
      drawOverlay(ctx, tl, st, env)
      if (now - lastUi > 200) {
        lastUi = now
        setTime(Math.min(timeRef.current, tl.duration))
      }
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [size.w, size.h, sprites, watermarks, trip.style.routeColor, styleDef.dark, locale, mediaVersion, trip.aiBy, trip.style.hideAiCredit])

  const duration = tl?.duration ?? 0
  // Atalhos: espaço toca/pausa, setas pulam 2 s, R recomeça.
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null
      if (el && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) && (el as HTMLInputElement).type !== 'range') return
      if (e.metaKey || e.ctrlKey || e.altKey) return
      const dur = tlRef.current?.duration ?? 0
      if (e.key === ' ' || e.key === 'k') {
        e.preventDefault()
        setPlaying((p) => !p)
      } else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault()
        timeRef.current = Math.max(0, Math.min(dur, timeRef.current + (e.key === 'ArrowRight' ? 2 : -2)))
        setTime(timeRef.current)
      } else if (e.key === 'r' || e.key === 'R' || e.key === 'Home') {
        timeRef.current = 0
        setTime(0)
        setPlaying(true)
      }
    }
    window.addEventListener('keydown', on)
    return () => window.removeEventListener('keydown', on)
  }, [])

  return (
    <>
      <div className="stage-wrap" ref={wrapRef}>
        <div className="stage" style={{ width: size.w, height: size.h }} onClick={() => setPlaying((p) => !p)} title={t('preview.shortcuts')}>
          <div className="map-layer" ref={mapEl} />
          <canvas ref={canvasRef} />
        </div>
      </div>
      <div className="timebar" style={{ padding: '8px 16px 0', maxWidth: 720, margin: '0 auto', width: '100%' }}>
        <button className="btn btn-icon" onClick={() => setPlaying((p) => !p)} aria-label={playing ? t('preview.pause') : t('preview.play')}>
          <Icon name={playing ? 'pause' : 'play'} />
        </button>
        <button
          className="btn btn-icon btn-ghost"
          onClick={() => {
            timeRef.current = 0
            setPlaying(true)
          }}
          aria-label={t('preview.restart')}
        >
          <Icon name="restart" />
        </button>
        <input
          type="range"
          min={0}
          max={duration}
          step={0.05}
          value={time}
          aria-label="timeline"
          data-tip={t('tip.scrub')}
          onChange={(e) => {
            timeRef.current = Number(e.target.value)
            setTime(timeRef.current)
          }}
        />
        <span className="small muted">{t('preview.duration', { s: Math.round(duration) })}</span>
        {musicId !== 'none' && (
          <button className="btn btn-icon btn-ghost" onClick={() => setMuted((m) => !m)} aria-label={muted ? t('preview.unmute') : t('preview.mute')} data-tip={muted ? t('preview.unmute') : t('preview.mute')}>
            <Icon name={muted ? 'volumeOff' : 'volume'} />
          </button>
        )}
      </div>
    </>
  )
}
