import { StepView } from '@/core/stepViews'
import { LEAD } from '@/components/stage/motion'

// What a step sounds like. Every kind of action has a sound of its own, so that a viewer can
// follow the run with their ears: a value leaving, a value landing, a call opening, an answer
// arriving, a call closing, an expression being worked out.
// The sounds are made here with the browser's own synthesizer: there are no sound files.

export type SoundName = 'tick' | 'send' | 'land' | 'solve' | 'call' | 'answer' | 'close' | 'done'

// One sound of a step, and how long after the start of the step it plays, in milliseconds.
export type Cue = { name: SoundName, at: number }

const keysOf = (view: StepView) => new Set(view.layers.flatMap(layer => layer.subs.map(sub => `${layer.id}:${sub.range[0]}:${sub.range[1]}`)))

type CueOptions = {
    // how long a value travels in this step; 0 when nothing moves on the screen
    flight: number
    isLastStep: boolean
}

// Picks the sounds of one step from what happens in it.
export const getCues = (view: StepView, previous: StepView | undefined, { flight, isLastStep }: CueOptions): Cue[] => {
    const cues: Cue[] = []
    const known = new Set((previous?.layers ?? []).map(layer => layer.id))
    const hasNewCall = !!previous && view.layers.some(layer => layer.depth > 0 && !known.has(layer.id))
    const hasAnswer = view.flights.some(item => item.kind === 'answer')
    const hasOther = view.flights.some(item => item.kind !== 'answer')

    if (hasNewCall) cues.push({ name: 'call', at: 0 })
    if (view.leaving) cues.push({ name: 'close', at: 0 })
    if (view.flights.length > 0) {
        // Nothing is heard leaving when nothing is seen leaving.
        if (flight > 0) cues.push({ name: 'send', at: flight * LEAD })
        if (hasOther) cues.push({ name: 'land', at: flight })
        if (hasAnswer) cues.push({ name: 'answer', at: flight })
    }
    if (isLastStep) cues.push({ name: 'done', at: view.flights.length > 0 ? flight + 120 : 0 })
    if (cues.length > 0) return cues

    // A part of the code that turns into its value without anything moving: it was worked out.
    const before = previous ? keysOf(previous) : new Set<string>()
    const isSolved = !!previous && [...keysOf(view)].some(key => !before.has(key))
    return [{ name: isSolved ? 'solve' : 'tick', at: 0 }]
}

type Tone = {
    type: OscillatorType
    // the pitch slides from one frequency to the other, in hertz
    from: number
    to: number
    // seconds
    length: number
    volume: number
    delay?: number
}

const SOUNDS: Record<SoundName, Tone[]> = {
    // a step where nothing moves: barely there, it only keeps the beat
    tick: [{ type: 'sine', from: 900, to: 720, length: 0.03, volume: 0.035 }],
    // a value leaves: a short rise
    send: [{ type: 'sine', from: 360, to: 740, length: 0.16, volume: 0.1 }],
    // a value lands: a soft drop
    land: [{ type: 'triangle', from: 540, to: 250, length: 0.12, volume: 0.2 }],
    // a part of the code becomes its value: a small click upward
    solve: [{ type: 'triangle', from: 620, to: 930, length: 0.07, volume: 0.12 }],
    // a call opens its card: two notes up
    call: [
        { type: 'triangle', from: 392, to: 392, length: 0.1, volume: 0.16 },
        { type: 'triangle', from: 587, to: 587, length: 0.14, volume: 0.16, delay: 0.09 },
    ],
    // an answer arrives: a bright ring
    answer: [
        { type: 'sine', from: 784, to: 784, length: 0.2, volume: 0.16 },
        { type: 'sine', from: 1175, to: 1175, length: 0.26, volume: 0.07, delay: 0.03 },
    ],
    // a call is finished and its card closes: the two notes of a call, back down
    close: [
        { type: 'triangle', from: 587, to: 587, length: 0.1, volume: 0.13 },
        { type: 'triangle', from: 392, to: 392, length: 0.16, volume: 0.13, delay: 0.09 },
    ],
    // the program is done: three notes up
    done: [
        { type: 'triangle', from: 523, to: 523, length: 0.12, volume: 0.15 },
        { type: 'triangle', from: 659, to: 659, length: 0.12, volume: 0.15, delay: 0.11 },
        { type: 'triangle', from: 784, to: 784, length: 0.3, volume: 0.17, delay: 0.22 },
    ],
}

const MASTER_VOLUME = 0.7
const SILENT = 0.0001

export type PlayOptions = {
    // how fast the step plays: its sounds come sooner when it plays faster
    rate?: number
    // true for a step that is undone: its sounds then play backward, last one first
    isReversed?: boolean
    // how long the step takes, in milliseconds at normal speed
    total?: number
}

// One tone as the synthesizer plays it. Times are in seconds after the start of the step.
export type Note = {
    type: OscillatorType
    start: number
    length: number
    from: number
    to: number
    volume: number
    // 'strike' is loud at once and dies away. 'swell' is the same tone played backward.
    shape: 'strike' | 'swell'
}

// Writes the sounds of a step out as notes. Backward, the step is a tape played in reverse: the
// last sound comes first, every pitch slides the other way, and every tone swells where it died away.
export const toNotes = (cues: Cue[], { rate = 1, isReversed = false, total = 0 }: PlayOptions = {}): Note[] => {
    const notes = cues.flatMap(cue => SOUNDS[cue.name].map((tone): Note => ({
        type: tone.type,
        start: cue.at / 1000 / rate + (tone.delay ?? 0),
        length: tone.length,
        from: tone.from,
        to: tone.to,
        volume: tone.volume,
        shape: 'strike',
    })))
    if (!isReversed) return notes
    const end = Math.max(total / 1000 / rate, ...notes.map(note => note.start + note.length))
    return notes
        .map((note): Note => ({ ...note, start: end - note.start - note.length, from: note.to, to: note.from, shape: 'swell' }))
        .sort((a, b) => a.start - b.start)
}

type AudioWindow = Window & { webkitAudioContext?: typeof AudioContext }

export type SoundPlayer = {
    // Plays the sounds of a step. What the step before still had to say goes quiet.
    play: (cues: Cue[], options?: PlayOptions) => void
    // Makes what is playing go quiet at once.
    hush: () => void
    stop: () => void
}

// The browser only lets a page make sound after the viewer has pressed a key or a button, so
// the synthesizer is started by the first sound, which always follows such a press.
export const createSoundPlayer = (): SoundPlayer => {
    let context: AudioContext | null = null
    let voice: GainNode | null = null

    const getContext = () => {
        if (typeof window === 'undefined') return null
        const Synth = window.AudioContext ?? (window as AudioWindow).webkitAudioContext
        if (!Synth) return null
        if (!context) context = new Synth()
        if (context.state === 'suspended') context.resume().catch(() => undefined)
        return context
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

            for (const note of toNotes(cues, options)) {
                const start = synth.currentTime + note.start + 0.01
                const end = start + note.length
                const edge = Math.min(0.012, note.length / 4)
                const oscillator = synth.createOscillator()
                const gain = synth.createGain()
                oscillator.type = note.type
                oscillator.frequency.setValueAtTime(note.from, start)
                if (note.to !== note.from) oscillator.frequency.exponentialRampToValueAtTime(note.to, end)
                gain.gain.setValueAtTime(SILENT, start)
                gain.gain.exponentialRampToValueAtTime(note.volume, note.shape === 'strike' ? start + edge : end - edge)
                gain.gain.exponentialRampToValueAtTime(SILENT, end)
                oscillator.connect(gain)
                gain.connect(out)
                oscillator.start(start)
                oscillator.stop(end + 0.03)
            }
        },
        hush,
        stop: () => {
            hush()
            context?.close().catch(() => undefined)
            context = null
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
