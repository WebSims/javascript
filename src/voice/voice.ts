import { toSpoken } from '@/voice/speakable'
import { MODEL, SPEED, VOICE, WorkerReply, WorkerRequest } from '@/voice/protocol'
import { getRecordedUrl, isRecorded } from '@/voice/recorded'
import { packSamples, readSound, unpackSamples, writeSound } from '@/voice/store'

// The voice of the page: it reads the sentence of a step, or what the coach of a lesson says.
//
// The sentences of the lessons are recorded ahead: those are small sound files, heard at once.
// Every other sentence (the steps of the viewer's own code) is made on the device by Kokoro, a
// small speech model that runs in the browser with WebAssembly. That model is a big download,
// so it comes only when a sentence needs it and the viewer has said yes.
//
// Making a sentence takes about as long as saying it, so the voice is always a little ahead:
// what will be said next is made while something else is heard, and what was made is kept.

export type VoiceState = {
    // what the viewer chose
    isOn: boolean
    // 'idle': the model is not asked for yet
    status: 'idle' | 'loading' | 'ready' | 'failed'
    // how much of the model is there, from 0 to 1
    progress: number
    // who is heard now, or null
    speaker: Speaker | null
    // who was being heard when the viewer paused the voice, or null: `resume` goes on from there
    pausedSpeaker: Speaker | null
    // the sentence that is due is still being made
    isMaking: boolean
    // the model was downloaded to this device before
    hasModel: boolean
    // A sentence that is not recorded is due, and the model is not there: the viewer is asked
    // whether to download it.
    needsModel: boolean
}

// The coach of a lesson, or the sentences of the steps.
export type Speaker = 'coach' | 'steps'

// 'ended': it was said to its end. 'cut': something else was said, or the voice is off.
export type SayResult = 'ended' | 'cut'

// the silence between two sentences, in milliseconds
const GAP = 140
// how many sentences stay ready in memory
const KEPT = 150
// a sentence that is ready sooner than this, in milliseconds, was never "being made" for the viewer
const MAKING_AFTER = 250

const SETTING = 'websims:voice'
const HAS_MODEL = 'websims:voice-model'

const readFlag = (name: string) => {
    try {
        return window.localStorage.getItem(name) === 'on'
    } catch {
        return false
    }
}

const saveFlag = (name: string, isOn: boolean) => {
    try {
        window.localStorage.setItem(name, isOn ? 'on' : 'off')
    } catch {
        // The choice then lasts for this visit only.
    }
}

const hasWindow = typeof window !== 'undefined'

let state: VoiceState = {
    isOn: hasWindow && readFlag(SETTING),
    status: 'idle',
    progress: 0,
    speaker: null,
    pausedSpeaker: null,
    isMaking: false,
    hasModel: hasWindow && readFlag(HAS_MODEL),
    needsModel: false,
}

const listeners = new Set<() => void>()

const set = (change: Partial<VoiceState>) => {
    const keys = Object.keys(change) as (keyof VoiceState)[]
    if (keys.every(key => state[key] === change[key])) return
    state = { ...state, ...change }
    for (const listener of listeners) listener()
}

// ---- the model, in its worker ----

let worker: Worker | null = null
let lastId = 0
const asked = new Map<number, (reply: WorkerReply | null) => void>()

type Job = { text: string, resolve: (sound: AudioBuffer | null) => void }

// the sentences that wait to be made
const jobs = new Map<string, Job>()
// every sentence that is made or being made
const sounds = new Map<string, Promise<AudioBuffer | null>>()
// what is being said now, and what each speaker will say next
let due: string[] = []
const soon = new Map<Speaker, string[]>()
let isBusy = false

const dropJobs = () => {
    for (const job of jobs.values()) {
        sounds.delete(job.text)
        job.resolve(null)
    }
    jobs.clear()
}

const fail = () => {
    worker?.terminate()
    worker = null
    for (const answer of asked.values()) answer(null)
    asked.clear()
    dropJobs()
    set({ status: 'failed', progress: 0, isMaking: false, needsModel: true })
}

const handleReply = (event: MessageEvent<WorkerReply>) => {
    const reply = event.data
    if (reply.type === 'progress') {
        if (state.status === 'loading' && reply.total > 0) set({ progress: Math.max(state.progress, Math.min(1, reply.loaded / reply.total)) })
        return
    }
    if (reply.type === 'ready') {
        saveFlag(HAS_MODEL, true)
        set({ status: 'ready', progress: 1, hasModel: true, needsModel: false })
        pump()
        return
    }
    if (reply.type === 'failed') {
        console.error('Voice error:', reply.message)
        fail()
        return
    }
    asked.get(reply.id)?.(reply)
    asked.delete(reply.id)
}

const load = () => {
    if (worker || !hasWindow || typeof Worker === 'undefined') return
    try {
        worker = new Worker(new URL('./kokoro.worker.ts', import.meta.url), { type: 'module' })
    } catch (error) {
        console.error('Voice error:', error)
        fail()
        return
    }
    worker.onmessage = handleReply
    worker.onerror = event => {
        console.error('Voice error:', event.message)
        fail()
    }
    set({ status: 'loading', progress: 0 })
    worker.postMessage({ type: 'load' } satisfies WorkerRequest)
}

const toSound = (samples: Float32Array, rate: number) => {
    const sound = new AudioBuffer({ length: Math.max(1, samples.length), sampleRate: rate })
    sound.getChannelData(0).set(samples)
    return sound
}

const make = async (text: string): Promise<AudioBuffer | null> => {
    const id = ++lastId
    const reply = await new Promise<WorkerReply | null>(resolve => {
        if (!worker) return resolve(null)
        asked.set(id, resolve)
        worker.postMessage({ type: 'say', id, text, voice: VOICE, speed: SPEED } satisfies WorkerRequest)
    })
    if (reply?.type !== 'said') return null
    // A copy is kept on the device. The sound itself is used at once.
    void writeSound(getKey(text), { samples: packSamples(reply.samples), rate: reply.rate })
    return toSound(reply.samples, reply.rate)
}

const getKey = (text: string) => `${MODEL.dtype}:${VOICE}:${SPEED}:${text}`

// Makes the next sentence: first what is being said now, then what comes next. A sentence
// nobody waits for any more is not made.
const pump = () => {
    if (isBusy || state.status !== 'ready') return
    const wanted = [...due, ...[...soon.values()].flat()]
    const text = wanted.find(item => jobs.has(item))
    if (text === undefined) {
        dropJobs()
        return
    }
    const job = jobs.get(text)!
    jobs.delete(text)
    isBusy = true
    make(text).then(sound => {
        job.resolve(sound)
        isBusy = false
        pump()
    })
}

// The recorded sound of a sentence of the lessons.
const fetchRecorded = async (text: string): Promise<AudioBuffer | null> => {
    const synth = getContext()
    if (!synth) return null
    try {
        const reply = await fetch(getRecordedUrl(text))
        if (!reply.ok) return null
        return await synth.decodeAudioData(await reply.arrayBuffer())
    } catch {
        return null
    }
}

// the viewer said "not now" to the model at this visit
let isDeclined = false
// false where the page only says what is recorded: see setInLesson
let canAsk = true

// A sentence that the model has to make. Without the model there is no sound: the model is
// loaded when the viewer had it before, or the viewer is asked.
const makeLater = (text: string) => {
    if (state.status !== 'ready') {
        if (state.status === 'idle' && state.hasModel) load()
        else if (state.status === 'idle' && !isDeclined && canAsk) set({ needsModel: true })
        return Promise.resolve(null)
    }
    return new Promise<AudioBuffer | null>(resolve => {
        jobs.set(text, { text, resolve })
        pump()
    })
}

// The sound of a sentence: from memory, recorded, from what the device kept, or made now.
const getSound = (text: string) => {
    const known = sounds.get(text)
    if (known) {
        // asked for again: it stays longer
        sounds.delete(text)
        sounds.set(text, known)
        return known
    }
    const sound = (async () => {
        const recorded = isRecorded(text) ? await fetchRecorded(text) : null
        if (recorded) return recorded
        const stored = await readSound(getKey(text))
        return stored ? toSound(unpackSamples(stored.samples), stored.rate) : makeLater(text)
    })()
    sounds.set(text, sound)
    // A sentence without a sound is asked for again next time: the model may be there by then.
    void sound.then(result => {
        if (!result && sounds.get(text) === sound) sounds.delete(text)
    })
    for (const old of sounds.keys()) {
        if (sounds.size <= KEPT) break
        if (!jobs.has(old) && !due.includes(old)) sounds.delete(old)
    }
    return sound
}

// ---- what is heard ----

type AudioWindow = Window & { webkitAudioContext?: typeof AudioContext }

let context: AudioContext | null = null

// The browser only lets a page make sound after the viewer has pressed a key or a button.
const wake = () => {
    if (context?.state === 'suspended') context.resume().catch(() => undefined)
}

const getContext = () => {
    if (!hasWindow) return null
    const Synth = window.AudioContext ?? (window as AudioWindow).webkitAudioContext
    if (!Synth) return null
    if (!context) {
        context = new Synth()
        context.onstatechange = () => {
            if (context?.state === 'running' && current?.source) set({ speaker: current.speaker })
        }
        window.addEventListener('pointerdown', wake, { capture: true })
        window.addEventListener('keydown', wake, { capture: true })
    }
    wake()
    return context
}

type Utterance = {
    speaker: Speaker
    finish: (result: SayResult) => void
    source?: AudioBufferSourceNode
    gain?: GainNode
    timer?: ReturnType<typeof setTimeout>
    // the sentence that is heard, and where in it: when it started, and from how far in
    index: number
    startedAt: number
    offset: number
    // set while the viewer has paused it: the sentence, and how far in it goes on
    paused?: { index: number, offset: number }
    // goes on with sentence `index`, `offset` seconds in
    play?: (index: number, offset?: number) => void
}

let current: Utterance | null = null

const end = (utterance: Utterance, result: SayResult) => {
    clearTimeout(utterance.timer)
    if (current === utterance) {
        current = null
        due = []
        set({ speaker: null, pausedSpeaker: null, isMaking: false })
    }
    utterance.finish(result)
}

// What is being said goes quiet at once.
const hush = () => {
    const utterance = current
    if (!utterance) return
    const { source, gain } = utterance
    if (source && gain && context) {
        source.onended = null
        gain.gain.setTargetAtTime(0.0001, context.currentTime, 0.012)
        source.stop(context.currentTime + 0.06)
    }
    end(utterance, 'cut')
}

const canSpeak = () => state.isOn

// The viewer pauses what is being said. It goes on from that place with `resume`. Whoever waits
// for the text to end goes on waiting.
const pause = () => {
    const utterance = current
    if (!utterance || utterance.paused) return
    clearTimeout(utterance.timer)
    const { source, gain } = utterance
    let place = { index: utterance.index, offset: 0 }
    if (source && gain && context) {
        source.onended = null
        place = { index: utterance.index, offset: utterance.offset + context.currentTime - utterance.startedAt }
        gain.gain.setTargetAtTime(0.0001, context.currentTime, 0.012)
        source.stop(context.currentTime + 0.06)
        utterance.source = undefined
    } else if (utterance.startedAt > 0) {
        // between two sentences: the next one comes when it goes on
        place = { index: utterance.index + 1, offset: 0 }
    }
    utterance.paused = place
    set({ speaker: null, pausedSpeaker: utterance.speaker, isMaking: false })
}

const resume = () => {
    const utterance = current
    const place = utterance?.paused
    if (!utterance || !place) return
    utterance.paused = undefined
    set({ pausedSpeaker: null })
    utterance.play?.(place.index, place.offset)
}

// Says a text. What was being said before is cut off. The answer comes when the text has been
// said to its end, or when it was cut off.
const say = (text: string, speaker: Speaker): Promise<SayResult> => {
    hush()
    if (!canSpeak()) return Promise.resolve('cut')
    const sentences = toSpoken(text)
    if (sentences.length === 0) return Promise.resolve('ended')

    return new Promise(resolve => {
        const utterance: Utterance = { speaker, finish: resolve, index: 0, startedAt: 0, offset: 0 }
        current = utterance
        due = sentences
        // Every sentence is asked for now, so the later ones are made while the first is heard.
        const parts = sentences.map(getSound)

        const play = async (index: number, offset = 0) => {
            if (utterance.paused) return
            if (index >= parts.length) return end(utterance, 'ended')
            utterance.timer = setTimeout(() => current === utterance && set({ isMaking: true }), MAKING_AFTER)
            const sound = await parts[index]
            clearTimeout(utterance.timer)
            if (current !== utterance || utterance.paused) return
            set({ isMaking: false })
            const synth = sound && getContext()
            if (!synth) return play(index + 1)

            const source = synth.createBufferSource()
            const gain = synth.createGain()
            source.buffer = sound
            source.connect(gain)
            gain.connect(synth.destination)
            utterance.source = source
            utterance.gain = gain
            source.onended = () => {
                if (current !== utterance) return
                utterance.source = undefined
                utterance.timer = setTimeout(() => play(index + 1), index + 1 < parts.length ? GAP : 0)
            }
            Object.assign(utterance, { index, startedAt: synth.currentTime, offset })
            source.start(0, Math.min(offset, sound.duration))
            if (synth.state === 'running') set({ speaker })
        }
        utterance.play = play
        play(0)
    })
}

// Gets ready what a speaker will say next, in the order it will be said.
const prepare = (speaker: Speaker, texts: string[]) => {
    if (!canSpeak()) return
    const sentences = texts.flatMap(toSpoken)
    soon.set(speaker, sentences)
    for (const sentence of sentences) void getSound(sentence)
    pump()
}

const turnOn = () => {
    saveFlag(SETTING, true)
    isDeclined = false
    set({ isOn: true })
    getContext()
}

const turnOff = () => {
    saveFlag(SETTING, false)
    hush()
    soon.clear()
    dropJobs()
    set({ isOn: false, needsModel: false })
}

// The viewer said yes to the model: it is downloaded, or loaded again after it failed.
const loadModel = () => {
    set({ needsModel: false })
    if (state.status === 'failed') set({ status: 'idle' })
    if (state.status === 'idle') load()
}

// A lesson is open: its coach has recorded lines to say, with or without the model.
let isInLesson = false

// `asksForModel` false: a sentence that is not recorded is left out, and the viewer is not
// asked for the model. That is a puzzle or a bug hunt: nearly all of it is recorded.
const setInLesson = (isIn: boolean, asksForModel = true) => {
    isInLesson = isIn
    canAsk = !isIn || asksForModel
}

// The viewer said "not now". In a lesson the voice goes on with what is recorded, and does not
// ask again until it is turned on again. Anywhere else there is nothing it could say: it turns off.
const declineModel = () => {
    if (!isInLesson) return turnOff()
    isDeclined = true
    set({ needsModel: false })
}

export const voice = {
    getState: () => state,
    subscribe: (listener: () => void) => {
        listeners.add(listener)
        return () => {
            listeners.delete(listener)
        }
    },
    turnOn,
    turnOff,
    loadModel,
    declineModel,
    setInLesson,
    say,
    prepare,
    hush,
    pause,
    resume,
}
