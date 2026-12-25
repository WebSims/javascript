import { VOICE } from '@/voice/protocol'

// A site that uses the simulator, like the lessons site, can record its sentences ahead with the
// same voice, one small sound file each. Such a sentence is heard at once, and the model that
// makes sentences on the device is not needed for it. The playground has no recordings.

let recorded = new Set<string>()
let folder = `${import.meta.env.BASE_URL}voice/`

// The site says which sentences it recorded (their names, see getRecordedName) and the folder
// its files are served from. Until then nothing is recorded, and the model says every sentence.
export const setRecordings = (names: Iterable<string>, from = folder) => {
    recorded = new Set(names)
    folder = from
}

// The name of a sentence's file: a number made from its letters, the same on every device.
export const getRecordedName = (sentence: string) => {
    const text = `${VOICE}:${sentence}`
    let high = 0xdeadbeef
    let low = 0x41c6ce57
    for (let index = 0; index < text.length; index++) {
        const code = text.charCodeAt(index)
        high = Math.imul(high ^ code, 2654435761)
        low = Math.imul(low ^ code, 1597334677)
    }
    high = Math.imul(high ^ (high >>> 16), 2246822507) ^ Math.imul(low ^ (low >>> 13), 3266489909)
    low = Math.imul(low ^ (low >>> 16), 2246822507) ^ Math.imul(high ^ (high >>> 13), 3266489909)
    return (4294967296 * (2097151 & low) + (high >>> 0)).toString(36).padStart(11, '0')
}

export const isRecorded = (sentence: string) => recorded.has(getRecordedName(sentence))

export const getRecordedUrl = (sentence: string) => `${folder}${getRecordedName(sentence)}.mp3`
