import { useEffect, useState } from 'react'
import { getBlob } from '../storage/db'
import type { StopMedia } from '../model/types'

/** Miniatura de uma foto ou vídeo guardado no aparelho, com botão para tirar. */
export function MediaThumb({ item, onRemove, label }: { item: StopMedia; onRemove: () => void; label: string }) {
  const [url, setUrl] = useState<string>()
  useEffect(() => {
    let u: string | undefined
    getBlob(item.blobId).then((b) => {
      if (b) setUrl((u = URL.createObjectURL(b)))
    })
    return () => {
      if (u) URL.revokeObjectURL(u)
    }
  }, [item.blobId])
  return (
    <div className="media-thumb">
      {url &&
        (item.kind === 'photo' ? (
          <img src={url} alt="" />
        ) : (
          <video src={url} muted playsInline loop autoPlay />
        ))}
      {item.kind === 'video' && <span className="badge-video" aria-hidden="true">▶</span>}
      <button type="button" className="remove" onClick={onRemove} aria-label={label}>
        ×
      </button>
    </div>
  )
}

