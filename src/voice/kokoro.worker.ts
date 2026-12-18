/// <reference lib="webworker" />
import { KokoroTTS } from 'kokoro-js'
import { MODEL, WorkerReply, WorkerRequest } from '@/voice/protocol'

// The voice runs here, away from the page, so that the canvas keeps moving while a sentence is
// made. The model is Kokoro, run with WebAssembly: nothing that is said leaves the device.

const scope = self as unknown as DedicatedWorkerGlobalScope
const reply = (message: WorkerReply, transfer: Transferable[] = []) => scope.postMessage(message, transfer)

let model: Promise<KokoroTTS> | null = null

// The model comes in several files. What the page shows is how much of all of them is there.
const load = () => {
    const files = new Map<string, { loaded: number, total: number }>()
    model ??= KokoroTTS.from_pretrained(MODEL.id, {
        dtype: MODEL.dtype,
        device: 'wasm',
        progress_callback: info => {
            if (info.status !== 'progress') return
            files.set(info.file, { loaded: info.loaded, total: info.total })
            let loaded = 0
            let total = 0
            for (const file of files.values()) {
                loaded += file.loaded
                total += file.total
            }
            reply({ type: 'progress', loaded, total })
        },
    })
    return model
}

// One request at a time: the model can't make two sentences at once.
let last: Promise<unknown> = Promise.resolve()

const handle = async (request: WorkerRequest) => {
    if (request.type === 'load') {
        try {
            await load()
            reply({ type: 'ready' })
        } catch (error) {
            model = null
            reply({ type: 'failed', message: error instanceof Error ? error.message : String(error) })
        }
        return
    }
    try {
        const tts = await load()
        const audio = await tts.generate(request.text, { voice: request.voice as never, speed: request.speed })
        const samples = audio.audio
        reply({ type: 'said', id: request.id, samples, rate: audio.sampling_rate }, [samples.buffer])
    } catch (error) {
        reply({ type: 'unsaid', id: request.id, message: error instanceof Error ? error.message : String(error) })
    }
}

scope.onmessage = (event: MessageEvent<WorkerRequest>) => {
    last = last.then(() => handle(event.data))
}
