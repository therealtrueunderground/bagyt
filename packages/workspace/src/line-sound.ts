/** The sound of the line, made on the spot: no audio files to load. Starts only after a person has pressed something. */
import type { LineSound } from './sorting-line'

const key = 'bagyt-line-sound'
export const soundWanted = (fallback: boolean) => { try { const saved = localStorage.getItem(key); return saved === null ? fallback : saved === '1' } catch { return fallback } }
export const rememberSound = (on: boolean) => { try { localStorage.setItem(key, on ? '1' : '0') } catch { /* The choice lives until the page closes. */ } }

/** The bench every sound is made on: noise, a hit, a note. Must be called from a click or a key press, otherwise the browser keeps it silent. */
export function synth() {
  const Audio = globalThis.AudioContext
  if (!Audio) return null
  let ctx: AudioContext
  try { ctx = new Audio() } catch { return null }
  const out = ctx.createGain(), calm = ctx.createDynamicsCompressor(); out.gain.value = .8; out.connect(calm).connect(ctx.destination)
  const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), data = noise.getChannelData(0)
  for (let i = 0, x = 7; i < data.length; i++) { x = Math.imul(x, 48271) % 0x7fffffff; data[i] = x / 0x3fffffff - 1 }
  function hit(length: number, loud: number, low: number, tone: number, bright = 900) {
    const at = ctx.currentTime, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain()
    s.buffer = noise; f.type = 'lowpass'; f.frequency.setValueAtTime(bright, at); f.frequency.exponentialRampToValueAtTime(low, at + length)
    g.gain.setValueAtTime(loud, at); g.gain.exponentialRampToValueAtTime(.001, at + length); s.connect(f).connect(g).connect(out); s.start(at, at % 1, length + .02)
    const o = ctx.createOscillator(), og = ctx.createGain(); o.frequency.setValueAtTime(tone, at); o.frequency.exponentialRampToValueAtTime(tone * .55, at + length)
    og.gain.setValueAtTime(loud * .8, at); og.gain.exponentialRampToValueAtTime(.001, at + length); o.connect(og).connect(out); o.start(at); o.stop(at + length + .02)
  }
  function note(pitch: number, after: number, length: number, loud: number, type: OscillatorType = 'triangle') {
    const at = ctx.currentTime + after, o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.value = pitch
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(loud, at + .012); g.gain.setValueAtTime(loud, at + length * .6); g.gain.exponentialRampToValueAtTime(.001, at + length)
    o.connect(g).connect(out); o.start(at); o.stop(at + length + .02)
  }
  return { ctx, out, noise, hit, note, set(on: boolean) { if (on) void ctx.resume(); else void ctx.suspend() }, close() { void ctx.close() } }
}

export type SwitchableSound = LineSound & { set(on: boolean): void; close(): void }
export function lineSound(): SwitchableSound | null {
  const bench = synth(); if (!bench) return null
  const { ctx, out, noise, hit, note } = bench

  // The belt: low rumble of rollers under a quiet motor note.
  const belt = ctx.createGain(); belt.gain.value = 0; belt.connect(out)
  const rumble = ctx.createBufferSource(), soft = ctx.createBiquadFilter(); rumble.buffer = noise; rumble.loop = true; soft.type = 'lowpass'; soft.frequency.value = 210
  const rub = ctx.createGain(); rub.gain.value = .5; rumble.connect(soft).connect(rub).connect(belt); rumble.start()
  const motor = ctx.createOscillator(), hum = ctx.createGain(), round = ctx.createBiquadFilter(); motor.type = 'sawtooth'; motor.frequency.value = 40; hum.gain.value = .05; round.type = 'lowpass'; round.frequency.value = 300
  motor.connect(round).connect(hum).connect(belt); motor.start()

  return {
    belt(on) {
      const at = ctx.currentTime; belt.gain.cancelScheduledValues(at); belt.gain.setTargetAtTime(on ? .55 : 0, at, on ? .18 : .3)
      motor.frequency.cancelScheduledValues(at); motor.frequency.setTargetAtTime(on ? 92 : 38, at, on ? .22 : .35)
    },
    sense() { note(1320, 0, .06, .07, 'square') },
    relay() { hit(.05, .35, 700, 190, 5200) },
    land(force) { const k = Math.min(1, force / 4.5); hit(.16 + k * .16, .28 + k * .75, 90, 118 - k * 46, 700 + k * 900) },
    done(ok) { if (ok) { note(523.25, .1, .16, .16); note(783.99, .27, .42, .16) } else { note(196, .1, .22, .11, 'square'); note(155.56, .36, .42, .11, 'square') } },
    set: bench.set, close: bench.close,
  }
}
