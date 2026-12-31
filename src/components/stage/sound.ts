import { StepView } from '@/core/stepViews'
import { LEAD, PRESS, TIMING, getBurstTimes } from '@/components/stage/motion'
import { Layer, getSoundLength, renderSound, reverseSound } from '@/components/stage/synth'

// What a step sounds like. Every kind of action has a sound of its own, so that a viewer can
// follow the run with their ears: a beam reading a value, a value leaving and landing, an
// envelope of values opening, an answer coming back up its tube, a call opening and closing.
// The sounds are written out as samples here (synth.ts): there are no sound files. Undone, a
// step plays the very same samples backward.

export type SoundName = 'tick' | 'laser' | 'send' | 'land' | 'paper' | 'tube' | 'solve' | 'call' | 'answer' | 'close' | 'print' | 'done'

// One sound of a step, and how long after the start of the step it plays, in milliseconds.
export type Cue = { name: SoundName, at: number }

const keysOf = (view: StepView) => new Set(view.layers.flatMap(layer => layer.subs.map(sub => `${layer.id}:${sub.range[0]}:${sub.range[1]}`)))

type CueOptions = {
    // how long a value travels in this step; 0 when nothing moves on the screen
    flight: number
    isLastStep: boolean
}

// An envelope opens just before the values in it drop out, in milliseconds.
const PAPER_EARLY = 60

// Picks the sounds of one step from what happens in it. They match what is seen (Flights.tsx):
// a beam goes out first, the value leaves after it and lands at the end of its flight.
export const getCues = (view: StepView, previous: StepView | undefined, { flight, isLastStep }: CueOptions): Cue[] => {
    const cues: Cue[] = []
    const known = new Set((previous?.layers ?? []).map(layer => layer.id))
    const hasNewCall = !!previous && view.layers.some(layer => layer.depth > 0 && !known.has(layer.id))
    const kinds = new Set(view.flights.map(item => item.kind))
    const hasOther = view.flights.some(item => item.kind !== 'answer')
    const leave = flight * LEAD

    // The spirit of the called function flies to the call, its button is pressed, and the light leaves.
    if (view.calling) cues.push({ name: 'laser', at: 0 }, { name: 'land', at: TIMING.flight }, { name: 'solve', at: PRESS.at + PRESS.duration * 0.6 }, { name: 'send', at: PRESS.light })
    if (hasNewCall) cues.push({ name: 'call', at: 0 })
    if (view.leaving) cues.push({ name: 'close', at: 0 })
    if (previous && view.output.length > previous.output.length) cues.push({ name: 'print', at: 0 })
    if (view.flights.length > 0) {
        // Nothing is heard on its way when nothing is seen on its way.
        if (flight > 0) {
            if (kinds.has('read')) cues.push({ name: 'laser', at: 0 })
            if (kinds.has('write')) cues.push({ name: 'send', at: leave })
            if (kinds.has('argument')) cues.push({ name: 'send', at: leave }, { name: 'paper', at: Math.max(leave, flight - PAPER_EARLY) })
            if (kinds.has('answer')) cues.push({ name: 'tube', at: leave })
        }
        if (hasOther) cues.push({ name: 'land', at: flight })
        if (kinds.has('answer')) cues.push({ name: 'answer', at: flight })
    }
    if (isLastStep) cues.push({ name: 'done', at: view.flights.length > 0 ? flight + 120 : 0 })
    if (cues.length > 0) return dedupe(cues)

    // A scope makes its variables: one click for each, as fast as they show up.
    const made = view.layers.flatMap(layer => layer.memory).filter(cell => cell.changed && cell.isMade)
    if (made.length > 0) return getBurstTimes(made.length).map(at => ({ name: 'tick', at }))

    // A part of the code that turns into its value without anything moving: it was worked out.
    const before = previous ? keysOf(previous) : new Set<string>()
    const isSolved = !!previous && [...keysOf(view)].some(key => !before.has(key))
    return [{ name: isSolved ? 'solve' : 'tick', at: 0 }]
}

const dedupe = (cues: Cue[]) => cues.filter((cue, position) => cues.findIndex(other => other.name === cue.name && other.at === cue.at) === position)

const note = (wave: 'sine' | 'triangle', frequency: number, at: number, length: number, volume: number): Layer =>
    ({ kind: 'tone', wave, from: frequency, to: frequency, at, length, volume })

// What each sound is made of. Short and soft: they keep the beat of the run, they do not shout.
export const SOUNDS: Record<SoundName, Layer[]> = {
    // a step where nothing moves: a dry click, barely there
    tick: [
        { kind: 'tone', wave: 'sine', from: 1900, to: 1300, length: 0.025, volume: 0.05 },
        { kind: 'noise', filter: 'highpass', from: 5000, to: 5000, length: 0.012, volume: 0.05 },
    ],
    // a beam reads a value: a thin, quick zap that falls
    laser: [
        { kind: 'tone', wave: 'saw', from: 2600, to: 420, length: 0.13, volume: 0.045, attack: 0.002 },
        { kind: 'tone', wave: 'sine', from: 3400, to: 900, length: 0.1, volume: 0.07, attack: 0.002 },
    ],
    // a value leaves: air rushing past it
    send: [
        { kind: 'noise', filter: 'bandpass', from: 500, to: 3200, q: 2.2, length: 0.26, volume: 0.32, shape: 'swell' },
        { kind: 'tone', wave: 'sine', from: 360, to: 720, length: 0.18, volume: 0.05, shape: 'swell' },
    ],
    // a value lands: a small thud with a hard edge, and the ring of the shockwave
    land: [
        { kind: 'tone', wave: 'sine', from: 190, to: 62, length: 0.17, volume: 0.2, attack: 0.002 },
        { kind: 'noise', filter: 'lowpass', from: 2600, to: 400, length: 0.05, volume: 0.22, attack: 0.001 },
        { kind: 'tone', wave: 'triangle', from: 540, to: 260, length: 0.11, volume: 0.12 },
    ],
    // an envelope opens: two flicks of paper
    paper: [
        { kind: 'noise', filter: 'highpass', from: 2600, to: 4200, length: 0.045, volume: 0.22, attack: 0.002 },
        { kind: 'noise', filter: 'bandpass', from: 3200, to: 1800, q: 1.4, at: 0.05, length: 0.06, volume: 0.25, attack: 0.002 },
    ],
    // an answer goes up its tube: a round bubble that rises
    tube: [
        { kind: 'tone', wave: 'sine', from: 260, to: 880, length: 0.2, volume: 0.1, shape: 'swell' },
        { kind: 'noise', filter: 'bandpass', from: 700, to: 1800, q: 6, length: 0.22, volume: 0.14, shape: 'swell' },
    ],
    // a part of the code becomes its value: a small glassy click upward
    solve: [
        { kind: 'tone', wave: 'triangle', from: 640, to: 960, length: 0.07, volume: 0.12 },
        { kind: 'tone', wave: 'sine', from: 1920, to: 2880, length: 0.05, volume: 0.03 },
    ],
    // a call opens its card: two notes up over a soft rush
    call: [
        note('triangle', 392, 0, 0.11, 0.16),
        note('triangle', 587, 0.09, 0.16, 0.16),
        { kind: 'noise', filter: 'bandpass', from: 400, to: 1600, q: 1.5, length: 0.22, volume: 0.12, shape: 'swell' },
    ],
    // an answer arrives: a bright ring
    answer: [
        note('sine', 784, 0, 0.22, 0.16),
        note('sine', 1175, 0.03, 0.28, 0.07),
        note('sine', 2350, 0.03, 0.12, 0.015),
    ],
    // a call is finished and its card closes: the two notes of a call, back down
    close: [
        note('triangle', 587, 0, 0.1, 0.13),
        note('triangle', 392, 0.09, 0.17, 0.13),
    ],
    // the program prints: the head of a small printer rattles over the paper, and the paper moves up
    print: [
        ...[0, 0.04, 0.08, 0.12, 0.16].map((at): Layer => ({ kind: 'noise', filter: 'bandpass', from: 2400, to: 2000, q: 3, at, length: 0.022, volume: 0.2, attack: 0.002 })),
        { kind: 'noise', filter: 'bandpass', from: 700, to: 1500, q: 2, at: 0.19, length: 0.1, volume: 0.16, shape: 'swell' },
    ],
    // the program is done: three notes up and a shimmer
    done: [
        note('triangle', 523, 0, 0.13, 0.15),
        note('triangle', 659, 0.11, 0.13, 0.15),
        note('triangle', 784, 0.22, 0.34, 0.17),
        note('sine', 1568, 0.24, 0.4, 0.03),
    ],
}

const MASTER_VOLUME = 0.7
const SILENT = 0.0001

export type PlayOptions = {
    // how fast the step plays: its sounds come sooner when it plays faster. Their pitch stays.
    rate?: number
    // true for a step that is undone: its sounds then play backward, last one first
    isReversed?: boolean
    // how long the step takes, in milliseconds at normal speed
    total?: number
    // The moment of the film the step starts to play from, in milliseconds at normal speed, like
    // a cue's `at`. Played forward, what is before it is not heard again; played backward, what
    // is after it. A sound it falls in the middle of is heard from there on.
    from?: number
}

// One sound as it is played: `delay` seconds from now, from `offset` seconds into its samples.
export type Play = { name: SoundName, isReversed: boolean, delay: number, offset: number }

// When each sound of a step plays. Backward, the step is a tape played in reverse: a sound is
// heard while the film goes back over the time it took going forward, so the last sound comes
// first and each one ends where it began. `lengths` says how long each sound is, in seconds.
export const planSounds = (cues: Cue[], { rate = 1, isReversed = false, total = 0, from }: PlayOptions = {}, lengths: (name: SoundName) => number = getLength): Play[] => {
    const plays = cues.flatMap((cue): Play[] => {
        const length = lengths(cue.name)
        // in milliseconds of the film: where the sound starts, and where it would end at this rate
        const start = cue.at
        const end = cue.at + length * 1000 * rate
        if (!isReversed) {
            const delay = (start - (from ?? 0)) / rate / 1000
            return delay >= 0 ? [{ name: cue.name, isReversed, delay, offset: 0 }] : -delay < length ? [{ name: cue.name, isReversed, delay: 0, offset: -delay }] : []
        }
        // Played backward from the end, the step waits for none of its sounds.
        const top = from ?? Math.max(total, ...cues.map(other => other.at + lengths(other.name) * 1000 * rate))
        const delay = (top - end) / rate / 1000
        return delay >= 0 ? [{ name: cue.name, isReversed, delay, offset: 0 }] : -delay < length ? [{ name: cue.name, isReversed, delay: 0, offset: -delay }] : []
    })
    return plays.sort((a, b) => a.delay - b.delay)
}

const getLength = (name: SoundName) => getSoundLength(SOUNDS[name])

type AudioWindow = Window & { webkitAudioContext?: typeof AudioContext }

export type SoundPlayer = {
    // Plays the sounds of a step. What the step before still had to say goes quiet.
    play: (cues: Cue[], options?: PlayOptions) => void
    // A soft click for a step that the seekbar's knob passes: higher forward, lower backward.
    tick: (direction: 1 | -1) => void
    // Makes what is playing go quiet at once.
    hush: () => void
    stop: () => void
}

// How much higher or lower a tick of the knob sounds, as a speed of its samples.
const TICK_PITCH = { forward: 1.12, backward: 0.86 }

// The browser only lets a page make sound after the viewer has pressed a key or a button, so
// the synthesizer is started by the first sound, which always follows such a press.
export const createSoundPlayer = (): SoundPlayer => {
    let context: AudioContext | null = null
    let voice: GainNode | null = null
    // the sounds written out at the context's rate, forward and backward
    const buffers = new Map<string, AudioBuffer>()

    const getContext = () => {
        if (typeof window === 'undefined') return null
        const Synth = window.AudioContext ?? (window as AudioWindow).webkitAudioContext
        if (!Synth) return null
        if (!context) context = new Synth()
        if (context.state === 'suspended') context.resume().catch(() => undefined)
        return context
    }

    const getBuffer = (synth: AudioContext, name: SoundName, isReversed: boolean) => {
        const key = `${name}:${isReversed}`
        let buffer = buffers.get(key)
        if (!buffer) {
            const samples = renderSound(SOUNDS[name], synth.sampleRate)
            buffer = synth.createBuffer(1, samples.length, synth.sampleRate)
            buffer.getChannelData(0).set(isReversed ? reverseSound(samples) : samples)
            buffers.set(key, buffer)
        }
        return buffer
    }

    const start = (synth: AudioContext, out: AudioNode, name: SoundName, isReversed: boolean, delay: number, offset: number, speed = 1) => {
        const source = synth.createBufferSource()
        source.buffer = getBuffer(synth, name, isReversed)
        source.playbackRate.value = speed
        source.connect(out)
        source.start(synth.currentTime + 0.01 + delay, offset)
    }

    const hush = () => {
        if (!context || !voice) return
        const old = voice
        voice = null
        old.gain.cancelScheduledValues(context.currentTime)
        old.gain.setTargetAtTime(SILENT, context.currentTime, 0.015)
        setTimeout(() => old.disconnect(), 200)
    }

    return {
        play: (cues, options) => {
            const synth = getContext()
            if (!synth) return
            hush()
            const out = synth.createGain()
            out.gain.value = MASTER_VOLUME
            out.connect(synth.destination)
            voice = out
            for (const play of planSounds(cues, options)) start(synth, out, play.name, play.isReversed, play.delay, play.offset)
        },
        tick: direction => {
            const synth = getContext()
            if (!synth) return
            const out = synth.createGain()
            out.gain.value = MASTER_VOLUME
            out.connect(synth.destination)
            start(synth, out, 'tick', false, 0, 0, direction === 1 ? TICK_PITCH.forward : TICK_PITCH.backward)
            setTimeout(() => out.disconnect(), 300)
        },
        hush,
        stop: () => {
            hush()
            context?.close().catch(() => undefined)
            context = null
            buffers.clear()
        },
    }
}

const SETTING = 'websims:sound'

export const readSoundSetting = () => {
    try {
        return window.localStorage.getItem(SETTING) !== 'off'
    } catch {
        return true
    }
}

export const saveSoundSetting = (isOn: boolean) => {
    try {
        window.localStorage.setItem(SETTING, isOn ? 'on' : 'off')
    } catch {
        // The setting then lasts for this visit only.
    }
}
