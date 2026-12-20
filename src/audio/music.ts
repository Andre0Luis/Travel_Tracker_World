/**
 * Trilhas de fundo geradas no próprio aparelho (sem arquivo e sem direitos autorais de terceiros).
 * Cada trilha é um loop simples: baixo, acordes, arpejo e bateria leve.
 */
export type MusicId = 'happy' | 'chill' | 'none'
export const MUSIC_IDS: MusicId[] = ['happy', 'chill', 'none']

interface Track {
  bpm: number
  /** Acordes (notas MIDI) por compasso. */
  chords: number[][]
  drums: boolean
  arp: number[]
  lead: OscillatorType
  volume: number
}

const TRACKS: Record<Exclude<MusicId, 'none'>, Track> = {
  // Dó maior, I–V–vi–IV, 124 bpm: alegre e saltitante.
  happy: {
    bpm: 124,
    chords: [
      [60, 64, 67],
      [55, 59, 62],
      [57, 60, 64],
      [53, 57, 60],
    ],
    drums: true,
    arp: [0, 1, 2, 1, 0, 2, 1, 2],
    lead: 'square',
    volume: 0.8,
  },
  // Fá maior, I–iii–IV–V, 92 bpm: tranquila para trilhas e montanhas.
  chill: {
    bpm: 92,
    chords: [
      [53, 57, 60],
      [57, 60, 64],
      [58, 62, 65],
      [60, 64, 67],
    ],
    drums: false,
    arp: [0, 2, 1, 2],
    lead: 'triangle',
    volume: 0.75,
  },
}

const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12)

function note(ctx: BaseAudioContext, dest: AudioNode, type: OscillatorType, freq: number, t: number, dur: number, gain: number, attack = 0.005) {
  const o = ctx.createOscillator()
  const g = ctx.createGain()
  o.type = type
  o.frequency.setValueAtTime(freq, t)
  g.gain.setValueAtTime(0, t)
  g.gain.linearRampToValueAtTime(gain, t + attack)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  o.connect(g).connect(dest)
  o.start(t)
  o.stop(t + dur + 0.02)
}

function kick(ctx: BaseAudioContext, dest: AudioNode, t: number) {
  const o = ctx.createOscillator()
  const g = ctx.createGain()
  o.frequency.setValueAtTime(140, t)
  o.frequency.exponentialRampToValueAtTime(45, t + 0.12)
  g.gain.setValueAtTime(0.9, t)
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18)
  o.connect(g).connect(dest)
  o.start(t)
  o.stop(t + 0.2)
}

function hat(ctx: BaseAudioContext, dest: AudioNode, noise: AudioBuffer, t: number, gain: number) {
  const s = ctx.createBufferSource()
  s.buffer = noise
  const f = ctx.createBiquadFilter()
  f.type = 'highpass'
  f.frequency.value = 7000
  const g = ctx.createGain()
  g.gain.setValueAtTime(gain, t)
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05)
  s.connect(f).connect(g).connect(dest)
  s.start(t)
  s.stop(t + 0.06)
}

/** Gera a trilha com a duração pedida (com entrada e saída suaves). */
export async function renderMusic(id: MusicId, seconds: number, sampleRate = 44100): Promise<AudioBuffer | null> {
  if (id === 'none' || seconds <= 0) return null
  const tr = TRACKS[id]
  const len = Math.ceil(Math.min(seconds, 180) * sampleRate)
  const ctx = new OfflineAudioContext(2, len, sampleRate)
  const master = ctx.createGain()
  master.gain.setValueAtTime(0, 0)
  master.gain.linearRampToValueAtTime(tr.volume, 0.6)
  const end = len / sampleRate
  master.gain.setValueAtTime(tr.volume, Math.max(0.7, end - 1.8))
  master.gain.linearRampToValueAtTime(0, end)
  const comp = ctx.createDynamicsCompressor()
  master.connect(comp).connect(ctx.destination)
  const music = ctx.createGain()
  music.gain.value = 0.32
  music.connect(master)
  const drums = ctx.createGain()
  drums.gain.value = 0.35
  drums.connect(master)

  const noise = ctx.createBuffer(1, Math.ceil(sampleRate * 0.1), sampleRate)
  const nd = noise.getChannelData(0)
  for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1

  const beat = 60 / tr.bpm
  const bar = beat * 4
  for (let b = 0; b * bar < end; b++) {
    const t0 = b * bar
    const chord = tr.chords[b % tr.chords.length]
    // Baixo: tônica nos tempos 1 e 3, oitava no contratempo.
    for (let q = 0; q < 4; q++) {
      const t = t0 + q * beat
      if (t >= end) break
      const root = chord[0] - 24 + (q % 2 === 1 && id === 'happy' ? 12 : 0)
      note(ctx, music, 'triangle', hz(root), t, beat * 0.9, 0.9)
      if (tr.drums) {
        if (q % 2 === 0) kick(ctx, drums, t)
        hat(ctx, drums, noise, t + beat / 2, 0.5)
        if (q % 2 === 1) hat(ctx, drums, noise, t, 0.8)
      }
    }
    // Acordes curtinhos (pluck) no contratempo.
    for (let q = 0; q < 4; q++) {
      const t = t0 + q * beat + (id === 'happy' ? beat / 2 : 0)
      if (t >= end) break
      for (const n of chord) note(ctx, music, 'sine', hz(n), t, id === 'happy' ? beat * 0.4 : beat * 1.6, 0.18, id === 'happy' ? 0.005 : 0.08)
    }
    // Arpejo em colcheias, uma oitava acima.
    const step = id === 'happy' ? beat / 2 : beat
    for (let i = 0; i * step < bar; i++) {
      const t = t0 + i * step
      if (t >= end) break
      const n = chord[tr.arp[i % tr.arp.length]] + 12
      note(ctx, music, tr.lead, hz(n), t, step * 0.8, id === 'happy' ? 0.1 : 0.16)
    }
  }
  return ctx.startRendering()
}

/** Toca a trilha na prévia, acompanhando o tempo da animação. */
export class MusicPlayer {
  private ctx: AudioContext | null = null
  private src: AudioBufferSourceNode | null = null
  private startedAt = 0
  private offset = 0
  buffer: AudioBuffer | null = null
  muted = false

  private ensure() {
    this.ctx ??= new AudioContext()
    return this.ctx
  }
  /** Libera o som (precisa de um toque da pessoa no navegador). */
  unlock() {
    const c = this.ensure()
    if (c.state === 'suspended') void c.resume()
  }
  get position() {
    if (!this.src || !this.ctx) return -1
    return this.offset + (this.ctx.currentTime - this.startedAt)
  }
  /** Chame a cada quadro: começa, para ou corrige o ponto da música. */
  sync(playing: boolean, t: number) {
    if (!playing || this.muted || !this.buffer || t >= this.buffer.duration) return this.stop()
    const c = this.ensure()
    if (c.state !== 'running') return
    if (this.src && Math.abs(this.position - t) < 0.25) return
    this.stop()
    const s = c.createBufferSource()
    s.buffer = this.buffer
    s.connect(c.destination)
    s.start(0, t)
    this.src = s
    this.startedAt = c.currentTime
    this.offset = t
  }
  stop() {
    try {
      this.src?.stop()
    } catch {
      /* já parou */
    }
    this.src?.disconnect()
    this.src = null
  }
  close() {
    this.stop()
    void this.ctx?.close()
    this.ctx = null
  }
}
