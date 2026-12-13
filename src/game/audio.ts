type Voice = { freq?: number; type?: OscillatorType; dur: number; gain?: number; slide?: number; noise?: boolean; delay?: number }

let ctx: AudioContext | null = null
let muted = false

const ATTACKS: Record<string, Voice[]> = {
  enforcer: [
    { freq: 70, type: 'sine', dur: 0.12, slide: 40, gain: 0.5 },
    { noise: true, dur: 0.08, gain: 0.3 },
  ],
  marksman: [
    { noise: true, dur: 0.02, gain: 0.25 },
    { freq: 3000, type: 'sine', dur: 0.2, slide: 600, gain: 0.15 },
  ],
  artillerist: [
    { noise: true, dur: 0.1, gain: 0.3 },
    { freq: 700, type: 'sine', dur: 0.35, slide: 280, gain: 0.2, delay: 0.08 },
    { freq: 55, type: 'sine', dur: 0.4, gain: 0.45, delay: 0.4 },
  ],
  medic: [
    { freq: 660, type: 'sine', dur: 0.12, gain: 0.2 },
    { freq: 990, type: 'sine', dur: 0.16, gain: 0.18, delay: 0.09 },
  ],
  infiltrator: [
    { noise: true, dur: 0.07, gain: 0.22 },
    { noise: true, dur: 0.07, gain: 0.22, delay: 0.08 },
  ],
  cryptomancer: [
    { freq: 800, type: 'square', dur: 0.04, gain: 0.08 },
    { freq: 1200, type: 'square', dur: 0.04, gain: 0.08, delay: 0.04 },
    { freq: 1600, type: 'square', dur: 0.04, gain: 0.08, delay: 0.08 },
    { freq: 2000, type: 'square', dur: 0.05, gain: 0.07, delay: 0.12 },
  ],
  colossus: [
    { freq: 45, type: 'sine', dur: 0.4, gain: 0.55 },
    { noise: true, dur: 0.2, gain: 0.25, delay: 0.02 },
  ],
  mason: [
    { freq: 90, type: 'triangle', dur: 0.16, slide: 50, gain: 0.4 },
    { noise: true, dur: 0.08, gain: 0.2 },
  ],
  thornsmith: [
    { noise: true, dur: 0.18, gain: 0.2 },
    { freq: 220, type: 'sawtooth', dur: 0.2, slide: 90, gain: 0.08, delay: 0.05 },
  ],
  projector: [
    { freq: 180, type: 'sine', dur: 0.2, slide: 320, gain: 0.2 },
  ],
  shade: [
    { freq: 520, type: 'sine', dur: 0.28, slide: 180, gain: 0.16 },
  ],
  censer: [
    { noise: true, dur: 0.3, gain: 0.12 },
    { freq: 140, type: 'triangle', dur: 0.3, gain: 0.1 },
  ],
  relay: [
    { freq: 120, type: 'sawtooth', dur: 0.22, slide: 40, gain: 0.12 },
    { noise: true, dur: 0.18, gain: 0.18 },
  ],
  bastion: [
    { freq: 220, type: 'sine', dur: 0.4, gain: 0.16 },
    { freq: 223, type: 'sine', dur: 0.4, gain: 0.12 },
  ],
  fog: [{ noise: true, dur: 0.45, gain: 0.16 }],
  block: [
    { noise: true, dur: 0.04, gain: 0.35 },
    { freq: 1100, type: 'sine', dur: 0.28, gain: 0.16 },
    { freq: 1650, type: 'sine', dur: 0.28, gain: 0.1 },
  ],
  heal: [
    { freq: 660, type: 'sine', dur: 0.1, gain: 0.18 },
    { freq: 990, type: 'sine', dur: 0.14, gain: 0.16, delay: 0.09 },
  ],
  freeze: [{ freq: 480, type: 'sine', dur: 0.3, slide: 160, gain: 0.16 }],
  poison: [{ freq: 160, type: 'triangle', dur: 0.22, gain: 0.14 }, { noise: true, dur: 0.16, gain: 0.08 }],
  move: [{ freq: 180, type: 'square', dur: 0.04, gain: 0.05 }],
  death: [{ freq: 420, type: 'sine', dur: 0.45, slide: 80, gain: 0.2 }],
}

function context(): AudioContext | null {
  if (muted) return null
  if (typeof window === 'undefined') return null
  if (!ctx) {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Ctx) return null
    ctx = new Ctx()
  }
  if (ctx.state === 'suspended') void ctx.resume()
  return ctx
}

function burst(audio: AudioContext, voice: Voice, when: number) {
  const gain = audio.createGain()
  gain.connect(audio.destination)
  const peak = voice.gain ?? 0.2
  gain.gain.setValueAtTime(0.0001, when)
  gain.gain.exponentialRampToValueAtTime(Math.max(0.001, peak), when + 0.01)
  gain.gain.exponentialRampToValueAtTime(0.0001, when + voice.dur)
  if (voice.noise) {
    const length = Math.max(1, Math.floor(audio.sampleRate * voice.dur))
    const buffer = audio.createBuffer(1, length, audio.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1
    const source = audio.createBufferSource()
    source.buffer = buffer
    const filter = audio.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.value = 1400
    source.connect(filter)
    filter.connect(gain)
    source.start(when)
    source.stop(when + voice.dur)
    return
  }
  const osc = audio.createOscillator()
  osc.type = voice.type ?? 'sine'
  osc.frequency.setValueAtTime(voice.freq ?? 440, when)
  if (voice.slide) osc.frequency.exponentialRampToValueAtTime(Math.max(40, voice.slide), when + voice.dur)
  osc.connect(gain)
  osc.start(when)
  osc.stop(when + voice.dur + 0.02)
}

export function setMuted(next: boolean) {
  muted = next
  try {
    localStorage.setItem('cipherforge-mute', next ? '1' : '0')
  } catch {
    /* ignore */
  }
}

export function isMuted(): boolean {
  return muted
}

export function loadMute() {
  try {
    muted = localStorage.getItem('cipherforge-mute') === '1'
  } catch {
    muted = false
  }
}

export function playSound(name: string) {
  const audio = context()
  const voices = ATTACKS[name]
  if (!audio || !voices) return
  const now = audio.currentTime + 0.01
  for (const voice of voices) burst(audio, voice, now + (voice.delay ?? 0))
}
