import { devices } from './devices'
// Synthesized wind and radio cues. Audio starts only from a user gesture.
export function createAudio() {
  let context: AudioContext | undefined
  let output: GainNode
  let noise: AudioBuffer
  let motor: OscillatorNode
  let volume: GainNode
  function enable(on: boolean) {
    if (on && !context && window.AudioContext) {
      context = new AudioContext()
      output = context.createGain()
      const limiter = context.createDynamicsCompressor()
      limiter.threshold.value = -8
      limiter.ratio.value = 12
      limiter.knee.value = 6
      limiter.attack.value = 0.002
      limiter.release.value = 0.1
      output.connect(limiter).connect(context.destination)
      noise = context.createBuffer(1, context.sampleRate * 4, context.sampleRate)
      const samples = noise.getChannelData(0)
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1
      const wind = context.createBufferSource()
      wind.buffer = noise
      wind.loop = true
      const filter = context.createBiquadFilter()
      filter.frequency.value = 340
      const lfo = context.createOscillator()
      lfo.frequency.value = 0.16
      const depth = context.createGain()
      depth.gain.value = 150
      lfo.connect(depth).connect(filter.frequency)
      lfo.start()
      const ambience = context.createGain()
      ambience.gain.value = 0.36
      wind.connect(filter).connect(ambience).connect(output)
      wind.start()
      motor = context.createOscillator()
      motor.type = 'triangle'
      volume = context.createGain()
      volume.gain.value = 0
      motor.connect(volume).connect(output)
      motor.start()
    }
    if (!context) return
    if (on) void context.resume()
    else {
      volume.gain.cancelScheduledValues(context.currentTime)
      volume.gain.value = 0
      void context.suspend()
    }
    output.gain.value = on ? 0.17 : 0
  }
  function flight(seconds: number, distance: number) {
    if (!context) return
    const now = context.currentTime
    const speed = Math.min(seconds, 1)
    motor.frequency.setTargetAtTime(54 + speed * 66 + Math.sin(seconds * 4) * 3, now, 0.08)
    volume.gain.setTargetAtTime((speed * 0.18) / (1 + distance * 0.28), now, 0.08)
  }
  function shot(slot: number, indoor: boolean, pan = 0, distance = 0) {
    const pitch = devices[slot].pitch
    if (!context) return
    const t = context.currentTime
    const volume = context.createGain()
    volume.gain.value = 1 / (1 + 0.09 * distance)
    const stereo = context.createStereoPanner()
    stereo.pan.value = pan
    volume.connect(stereo).connect(output)
    if (devices[slot].capacity && devices[slot].effect !== 'lob') {
      // Layer a fast broadband attack, resonant low mids, a delayed metallic
      // double click and diffuse reflections. Vary the source on every event.
      const rate = (pitch / 180) ** 0.55 * (0.95 + Math.random() * 0.1)
      const decay = devices[slot].effect === 'spread' ? 1.6 : slot === 6 ? 0.68 : 1
      function layer(delay: number, hz: number, q: number, level: number, seconds: number) {
        const src = context!.createBufferSource()
        src.buffer = noise
        const filter = context!.createBiquadFilter()
        filter.type = 'bandpass'
        filter.frequency.value = hz * rate
        filter.Q.value = q
        const env = context!.createGain()
        const at = t + delay
        env.gain.setValueAtTime(0, at)
        env.gain.linearRampToValueAtTime(level, at + 0.001)
        env.gain.exponentialRampToValueAtTime(0.001, at + seconds)
        src.connect(filter).connect(env).connect(volume)
        src.start(at, Math.random() * 3, seconds)
      }
      layer(0, 4200, 0.48, 2.2, 0.048)
      layer(0.002, 960, 0.72, 3.8, 0.14 * decay)
      layer(0.006, 175, 1.6, 8, 0.31 * decay)
      layer(0.032 * decay, 2400, 4, 1.35, 0.044)
      layer(0.069 * decay, 5400, 6, 0.82, 0.04)
      layer(indoor ? 0.022 : 0.09, 1250, 0.6, indoor ? 1.5 : 0.55, indoor ? 0.36 : 0.24)
      layer(indoor ? 0.061 : 0.18, 380, 0.8, indoor ? 1.8 : 0.76, indoor ? 0.74 : 0.58)
      return
    }
    const duration = Math.max(0.6, Math.min(1.6, 1200 / pitch))
    // Slightly different decay and latch return for each instrument.
    const latch = context.createBufferSource()
    latch.buffer = noise
    const high = context.createBiquadFilter()
    high.type = 'highpass'
    high.frequency.value = 3800
    const snap = context.createGain()
    const release = t + 0.055 * duration
    snap.gain.setValueAtTime(0.32, release)
    snap.gain.exponentialRampToValueAtTime(0.001, release + 0.045)
    latch.connect(high).connect(snap).connect(volume)
    latch.start(release, Math.random(), 0.05)
    // A short filtered transient plus a decaying body and room return.
    const transient = context.createBufferSource()
    transient.buffer = noise
    const band = context.createBiquadFilter()
    band.type = 'bandpass'
    band.frequency.value = pitch * 2
    const envelope = context.createGain()
    envelope.gain.setValueAtTime(1.25, t)
    envelope.gain.exponentialRampToValueAtTime(0.001, t + 0.09)
    transient.connect(band).connect(envelope).connect(volume)
    transient.start(t, Math.random())
    transient.stop(t + 0.12)
    const ripple = context.createOscillator()
    const gain = context.createGain()
    ripple.type = 'triangle'
    ripple.frequency.setValueAtTime(pitch, t)
    ripple.frequency.exponentialRampToValueAtTime(pitch * 0.055, t + 0.19 * duration)
    gain.gain.setValueAtTime(0.84, t)
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.24 * duration)
    ripple.connect(gain).connect(volume)
    const echo = context.createDelay()
    echo.delayTime.value = indoor ? 0.085 : 0.17
    const tail = context.createGain()
    tail.gain.value = indoor ? 0.36 : 0.1
    gain.connect(echo).connect(tail).connect(volume)
    envelope.connect(echo)
    ripple.start(t)
    ripple.stop(t + 0.25 * duration)
  }
  function cue(frequency = 540) {
    if (!context) return
    const tone = context.createOscillator()
    const gain = context.createGain()
    const t = context.currentTime
    tone.frequency.value = frequency
    tone.frequency.setValueAtTime(frequency * 1.5, t + 0.09)
    gain.gain.setValueAtTime(0.55, t)
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.38)
    tone.connect(gain).connect(output)
    tone.start()
    tone.stop(t + 0.4)
  }
  return {
    enable,
    cue,
    shot,
    flight,
    dispose: () => {
      void context?.close()
    },
  }
}
