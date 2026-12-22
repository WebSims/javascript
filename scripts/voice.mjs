// Records the voice of the lessons: one small sound file for every sentence a lesson can say,
// made with the same model and voice the page uses (Kokoro). Run it after a lesson's text or
// the sentences of the steps change:
//
//   npm run voice
//
// It makes only the sentences that are new, and removes the files no lesson says any more.
// It needs ffmpeg, and downloads the model (about 90 MB) the first time.

import { spawn } from 'node:child_process'
import { mkdir, readdir, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { createServer } from 'vite'
import { KokoroTTS } from 'kokoro-js'

const root = path.resolve(import.meta.dirname, '..')
const folder = path.join(root, 'public/voice')
const list = path.join(root, 'src/voice/recorded.json')
// enough for a clear voice: about 5 kilobytes for each second
const BITRATE = '40k'

// The texts come from the app's own code, so what is recorded is what the page will ask for.
const server = await createServer({
    root,
    configFile: false,
    appType: 'custom',
    logLevel: 'error',
    server: { middlewareMode: true, ws: false },
    optimizeDeps: { noDiscovery: true },
    resolve: { alias: { '@': path.join(root, 'src') } },
})
const load = file => server.ssrLoadModule(file)
const { LESSONS } = await load('/src/lessons/lessons.ts')
const { PUZZLES } = await load('/src/lessons/puzzles.ts')
const { BUGS } = await load('/src/lessons/bugs.ts')
const { PROJECTS } = await load('/src/lessons/projects.ts')
const { READINGS } = await load('/src/lessons/reads.ts')
const { getLessonTexts, getReadTexts, getPuzzleTexts, getBugTexts, getProjectTexts } = await load('/src/lessons/lines.ts')
const { toSpoken } = await load('/src/voice/speakable.ts')
const { getRecordedName } = await load('/src/voice/recorded.ts')
const { MODEL, VOICE, SPEED } = await load('/src/voice/protocol.ts')
await server.close()

// everything a lesson, a puzzle, a bug hunt or a project can say
const texts = [...LESSONS.flatMap(getLessonTexts), ...READINGS.flatMap(getReadTexts), ...PUZZLES.flatMap(getPuzzleTexts), ...BUGS.flatMap(getBugTexts), ...PROJECTS.flatMap(getProjectTexts)]
const sentences = new Map()
for (const text of texts) {
    for (const sentence of toSpoken(text)) sentences.set(getRecordedName(sentence), sentence)
}

await mkdir(folder, { recursive: true })
const there = new Set((await readdir(folder)).filter(file => file.endsWith('.mp3')).map(file => file.slice(0, -4)))
const missing = [...sentences].filter(([name]) => !there.has(name))
const unused = [...there].filter(name => !sentences.has(name))
console.log(`${sentences.size} sentences: ${missing.length} to record, ${unused.length} to remove.`)

const encode = (samples, rate, file) => new Promise((resolve, reject) => {
    const ffmpeg = spawn('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'f32le', '-ar', String(rate), '-ac', '1', '-i', 'pipe:0', '-codec:a', 'libmp3lame', '-b:a', BITRATE, file])
    ffmpeg.on('error', () => reject(new Error('ffmpeg is needed to record the voice, and it was not found.')))
    ffmpeg.on('close', code => code === 0 ? resolve() : reject(new Error(`ffmpeg stopped with code ${code}`)))
    ffmpeg.stdin.end(Buffer.from(samples.buffer, samples.byteOffset, samples.byteLength))
})

if (missing.length > 0) {
    const tts = await KokoroTTS.from_pretrained(MODEL.id, { dtype: MODEL.dtype, device: 'cpu' })
    let seconds = 0
    for (const [index, [name, sentence]] of missing.entries()) {
        const audio = await tts.generate(sentence, { voice: VOICE, speed: SPEED })
        await encode(audio.audio, audio.sampling_rate, path.join(folder, `${name}.mp3`))
        seconds += audio.audio.length / audio.sampling_rate
        if ((index + 1) % 20 === 0 || index + 1 === missing.length) console.log(`${index + 1} of ${missing.length} recorded (${Math.round(seconds)} seconds of speech)`)
    }
}
for (const name of unused) await rm(path.join(folder, `${name}.mp3`))

await writeFile(list, `${JSON.stringify([...sentences.keys()].sort(), null, 4)}\n`)
console.log('Done.')
