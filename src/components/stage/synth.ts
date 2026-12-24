// A small synthesizer that writes sounds out as samples, with no audio context. A sound written
// out can be played as it is, or turned around sample by sample: a step that is undone then
// sounds like the same tape played backward, exactly.

export type Wave = 'sine' | 'triangle' | 'saw' | 'square'

// How a part of a sound rises and falls. 'strike' is loud at once and dies away, like a hit.
// 'swell' rises and falls again, like air rushing past.
export type Shape = 'strike' | 'swell'

type Timing = {
    // seconds after the start of the sound
    at?: number
    length: number
    volume: number
    shape?: Shape
    // seconds it takes a strike to reach its full volume
    attack?: number
}

// A tone whose pitch slides from one frequency to the other, in hertz.
export type ToneLayer = Timing & { kind: 'tone', wave: Wave, from: number, to: number }

// Hiss through a filter whose frequency slides from one value to the other, in hertz. A narrow
// band of it is a whoosh, its low end a thump, its high end the rustle of paper.
export type NoiseLayer = Timing & { kind: 'noise', filter: 'bandpass' | 'lowpass' | 'highpass', from: number, to: number, q?: number }

export type Layer = ToneLayer | NoiseLayer

// The same sounds come out on every visit: the hiss comes from a fixed seed.
const createNoise = (seed: number) => {
    let state = seed >>> 0
    return () => {
        state = (state + 0x6d2b79f5) >>> 0
        let mixed = Math.imul(state ^ (state >>> 15), 1 | state)
        mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed
        return (((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296) * 2 - 1
    }
}

const getLevel = (time: number, { length, shape = 'strike', attack = 0.004 }: Timing) => {
    if (time < 0 || time > length) return 0
    const amount = time / length
    if (shape === 'swell') return Math.sin(Math.PI * amount) ** 2
    const rise = Math.min(attack, length / 4)
    if (time < rise) return time / rise
    // dies away, and is quite gone at the end, so nothing clicks
    const fall = (time - rise) / (length - rise)
    return Math.exp(-5 * fall) * (1 - fall)
}

const slide = (from: number, to: number, amount: number) => from * (to / from) ** amount

const playWave = (wave: Wave, phase: number) => {
    const turn = phase - Math.floor(phase)
    if (wave === 'sine') return Math.sin(2 * Math.PI * turn)
    if (wave === 'triangle') return 1 - 4 * Math.abs(turn - 0.5)
    if (wave === 'saw') return 2 * turn - 1
    return turn < 0.5 ? 1 : -1
}

// The filter of the hiss: a biquad as the Web Audio specification describes it (the RBJ cookbook).
const getFilter = (filter: NoiseLayer['filter'], frequency: number, q: number, rate: number) => {
    const omega = 2 * Math.PI * Math.min(frequency, rate * 0.45) / rate
    const alpha = Math.sin(omega) / (2 * q)
    const cos = Math.cos(omega)
    const a0 = 1 + alpha
    const shapes = {
        lowpass: [(1 - cos) / 2, 1 - cos, (1 - cos) / 2],
        highpass: [(1 + cos) / 2, -(1 + cos), (1 + cos) / 2],
        bandpass: [alpha, 0, -alpha],
    }
    const [b0, b1, b2] = shapes[filter]
    return { b0: b0 / a0, b1: b1 / a0, b2: b2 / a0, a1: (-2 * cos) / a0, a2: (1 - alpha) / a0 }
}

const addTone = (samples: Float32Array, layer: ToneLayer, rate: number) => {
    const start = Math.round((layer.at ?? 0) * rate)
    const count = Math.min(samples.length - start, Math.round(layer.length * rate))
    let phase = 0
    for (let index = 0; index < count; index++) {
        const time = index / rate
        phase += slide(layer.from, layer.to, time / layer.length) / rate
        samples[start + index] += playWave(layer.wave, phase) * getLevel(time, layer) * layer.volume
    }
}

// The filter's frequency is worked out again every this many samples.
const FILTER_STEP = 32

const addNoise = (samples: Float32Array, layer: NoiseLayer, rate: number, seed: number) => {
    const start = Math.round((layer.at ?? 0) * rate)
    const count = Math.min(samples.length - start, Math.round(layer.length * rate))
    const noise = createNoise(seed)
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0
    let filter = getFilter(layer.filter, layer.from, layer.q ?? 1, rate)
    for (let index = 0; index < count; index++) {
        const time = index / rate
        if (index % FILTER_STEP === 0) filter = getFilter(layer.filter, slide(layer.from, layer.to, time / layer.length), layer.q ?? 1, rate)
        const x0 = noise()
        const y0 = filter.b0 * x0 + filter.b1 * x1 + filter.b2 * x2 - filter.a1 * y1 - filter.a2 * y2
        x2 = x1
        x1 = x0
        y2 = y1
        y1 = y0
        samples[start + index] += y0 * getLevel(time, layer) * layer.volume
    }
}

// How long a sound made of these layers lasts, in seconds.
export const getSoundLength = (layers: Layer[]) => Math.max(0, ...layers.map(layer => (layer.at ?? 0) + layer.length))

// Writes a sound out as samples at `rate` per second. Loud parts are rounded off, never cut.
export const renderSound = (layers: Layer[], rate: number): Float32Array => {
    const samples = new Float32Array(Math.ceil(getSoundLength(layers) * rate) + 1)
    layers.forEach((layer, position) => {
        if (layer.kind === 'tone') addTone(samples, layer, rate)
        else addNoise(samples, layer, rate, 0x5eed + position * 7919)
    })
    for (let index = 0; index < samples.length; index++) samples[index] = Math.tanh(samples[index])
    return samples
}

// The same sound backward, from its last sample to its first.
export const reverseSound = (samples: Float32Array) => Float32Array.from(samples).reverse()
