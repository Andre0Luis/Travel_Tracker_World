import { useEffect, useState } from 'react'
import { useI18n } from '../i18n'
import { ROUTE_COLORS, STOP_ZOOMS, type AspectId, type MapStyleId, type Trip, type TripStyle } from '../model/types'
import { MAP_STYLE_IDS } from '../map/styles'
import { Player } from '../components/Player'
import { Icon } from '../components/Icons'

type Tab = 'map' | 'color' | 'speed' | 'music' | 'format'

export default function PreviewSheet({
  trip,
  onChange,
  onClose,
  onExport,
}: {
  trip: Trip
  onChange: (s: TripStyle) => void
  onClose: () => void
  onExport: () => void
}) {
  const { t } = useI18n()
  // No celular os ajustes começam fechados, para a prévia ficar grande. Tocar na aba aberta fecha de novo.
  const [tab, setTab] = useState<Tab | null>(() => (window.matchMedia?.('(max-width: 760px)').matches ? null : 'map'))
  const style = trip.style
  const set = (patch: Partial<TripStyle>) => onChange({ ...style, ...patch })

  useEffect(() => {
    const on = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', on)
    return () => window.removeEventListener('keydown', on)
  }, [onClose])

  return (
    <div className="sheet" role="dialog" aria-label={t('preview.title')}>
      <header className="topbar">
        <button className="btn btn-ghost back-btn" onClick={onClose} aria-label={t('editor.back')}>
          <Icon name="back" />
          <span className="back-label">{t('editor.back')}</span>
        </button>
        <h2 className="sheet-title">{trip.title}</h2>
        <button className="btn btn-primary" onClick={onExport} data-tip={t('tip.export')}>
          <Icon name="download" /> {t('preview.export')}
        </button>
      </header>
      <div style={{ display: 'grid', gridTemplateRows: '1fr auto', minHeight: 0 }}>
        <Player trip={trip} />
      </div>
      <div className="controls">
        <div className="tabs" role="tablist">
          {(['map', 'color', 'speed', 'music', 'format'] as Tab[]).map((k) => (
            <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(tab === k ? null : k)} data-tip={t(`tip.tab.${k}`)}>
              {t(`preview.tab.${k}`)}
            </button>
          ))}
        </div>
        {tab === 'map' && (
          <div className="speed-ctl">
            <div className="chip-row">
              {MAP_STYLE_IDS.map((m: MapStyleId) => (
                <button key={m} className="chip" aria-pressed={style.map === m} onClick={() => set({ map: m })} data-tip={t(`tip.map.${m}`)}>
                  {t(`preview.map.${m}`)}
                </button>
              ))}
              <button className="chip" aria-pressed={style.relief !== false} onClick={() => set({ relief: style.relief === false })} data-tip={t('tip.relief')}>
                <Icon name="mountain" /> {t('preview.map.relief')}
              </button>
            </div>
            <div className="zoom-row">
              <span className="field-label">{t('preview.zoom')}</span>
              <div className="chip-row">
                {STOP_ZOOMS.map((z) => (
                  <button key={z} className="chip" aria-pressed={(style.zoom ?? 'normal') === z} onClick={() => set({ zoom: z === 'normal' ? undefined : z })}
                    data-tip={t(`tip.zoom.${z}`)}>
                    {t(`preview.zoom.${z}`)}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
        {tab === 'music' && (
          <div className="chip-row">
            {(['happy', 'chill', 'none'] as const).map((m) => (
              <button
                key={m}
                className="chip"
                aria-pressed={(style.music ?? 'happy') === m}
                onClick={() => set({ music: m === 'happy' ? undefined : m })}
                data-tip={t(m === 'happy' ? 'tip.music.happy' : m === 'chill' ? 'tip.music.chill' : 'tip.music.none')}
              >
                {m !== 'none' && <Icon name="music" />} {t(m === 'happy' ? 'preview.music.happy' : m === 'chill' ? 'preview.music.chill' : 'preview.music.none')}
              </button>
            ))}
          </div>
        )}
        {tab === 'color' && (
          <div className="chip-row">
            {ROUTE_COLORS.map((c) => (
              <button
                key={c}
                className="swatch"
                style={{ background: c }}
                aria-pressed={style.routeColor === c}
                aria-label={c}
                data-tip={t('tip.color')}
                onClick={() => set({ routeColor: c })}
              />
            ))}
          </div>
        )}
        {tab === 'speed' && (
          <div className="speed-ctl">
            <div className="chip-row">
              {(
                [
                  [0.6, 'slow'],
                  [1, 'normal'],
                  [1.6, 'fast'],
                ] as const
              ).map(([v, k]) => (
                <button key={k} className="chip" aria-pressed={style.speed === v} onClick={() => set({ speed: v })} data-tip={t(`tip.speed.${k}`)}>
                  {t(`preview.speed.${k}`)}
                </button>
              ))}
            </div>
            <label className="speed-slider" data-tip={t('tip.speed.fine')}>
              <span>{t('preview.speed.fine')}</span>
              <input
                type="range"
                min={0.3}
                max={3}
                step={0.05}
                value={style.speed}
                onChange={(e) => set({ speed: Math.round(Number(e.target.value) * 100) / 100 })}
                aria-valuetext={style.speed.toFixed(2) + '×'}
              />
              <output>{style.speed.toFixed(2).replace(/0$/, '')}×</output>
            </label>
          </div>
        )}
        {tab === 'format' && (
          <div className="chip-row">
            {(
              [
                ['9:16', 'story'],
                ['1:1', 'square'],
              ] as [AspectId, string][]
            ).map(([v, k]) => (
              <button key={v} className="chip" aria-pressed={style.aspect === v} onClick={() => set({ aspect: v })} data-tip={t(k === 'story' ? 'tip.format.story' : 'tip.format.square')}>
                {t(k === 'story' ? 'preview.format.story' : 'preview.format.square')}
              </button>
            ))}
            {trip.aiBy && (
              <button className="chip" aria-pressed={!style.hideAiCredit} onClick={() => set({ hideAiCredit: !style.hideAiCredit || undefined })} data-tip={t('tip.aiCredit')}>
                ✨ {t('link.aiBy', { ai: trip.aiBy })}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
