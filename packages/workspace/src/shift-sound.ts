/** Sounds of the working places, made on the spot. No audio files to load. */
import { synth } from './line-sound'

export type ShiftSound = NonNullable<ReturnType<typeof shiftSound>>
export function shiftSound() {
  const bench = synth(); if (!bench) return null
  const { ctx, out, noise, hit, note } = bench
  const loop = (type: BiquadFilterType, pitch: number, q = .7) => { const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noise; s.loop = true; f.type = type; f.frequency.value = pitch; f.Q.value = q; g.gain.value = 0; s.connect(f).connect(g).connect(out); s.start(); return { f, g } }
  const glide = (p: AudioParam, to: number, slow = .06) => { p.cancelScheduledValues(ctx.currentTime); p.setTargetAtTime(to, ctx.currentTime, slow) }
  const people = loop('bandpass', 850, .5), blade = loop('bandpass', 3400, 1.6), motor = ctx.createOscillator(), hum = ctx.createGain(), soft = ctx.createBiquadFilter()
  motor.type = 'sawtooth'; motor.frequency.value = 90; soft.type = 'lowpass'; soft.frequency.value = 900; hum.gain.value = 0; motor.connect(soft).connect(hum).connect(out); motor.start()
  return {
    /** A small electric motor: how fast it turns and how hard it is loaded. */
    motor(speed: number, load = 0) { glide(hum.gain, speed ? .035 + load * .045 : 0); glide(motor.frequency, 90 + speed * 420 - load * 70) },
    /** The hall holds its breath or cheers. */
    crowd(level: number) { glide(people.g.gain, level * .22, .18); glide(people.f.frequency, 700 + level * 500, .3) },
    /** The saw: a high ring that sinks while the disc is in the steel. */
    saw(on: boolean, deep = 0) { glide(blade.g.gain, on ? .1 + deep * .22 : 0, .04); glide(blade.f.frequency, 4200 - deep * 1500, .05) },
    clash(force: number) { hit(.12 + force * .1, .3 + force * .5, 160, 210 - force * 60, 4200) },
    /** Steel on steel. */
    clang(force: number) { hit(.1, .2 + force * .3, 500, 320, 6000); for (const [k, p] of [1, 2.76, 5.4].entries()) note((520 - force * 180) * p, 0, .5 - k * .12, .05 * force / (k + 1), 'sine') },
    thud(force: number) { hit(.2, .3 + force * .5, 80, 95, 500) },
    tick() { hit(.025, .16, 1500, 900, 6000) },
    tap() { hit(.03, .1, 700, 420, 2600) },
    beep(high = false) { note(high ? 1318.5 : 880, 0, high ? .34 : .1, .1, 'square') },
    alarm() { for (const k of [0, 1, 2]) { note(740, k * .22, .1, .09, 'square'); note(554, k * .22 + .11, .1, .09, 'square') } },
    good() { note(523.25, 0, .12, .13); note(659.25, .11, .12, .13); note(783.99, .22, .34, .14) },
    win() { for (const [i, p] of [523.25, 659.25, 783.99, 1046.5].entries()) note(p, i * .13, i === 3 ? .7 : .16, .15) },
    bad() { note(196, 0, .2, .1, 'square'); note(155.56, .22, .4, .1, 'square') },
    bell() { for (let k = 0; k < 9; k++) { note(1975, k * .09, .08, .05, 'square'); note(2637, k * .09 + .045, .07, .03, 'square') } },
    set: bench.set, close: bench.close,
  }
}
