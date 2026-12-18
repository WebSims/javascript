import names from '@/voice/recorded.json'
import { VOICE } from '@/voice/protocol'

// The sentences of the lessons are recorded ahead with the same voice (scripts/voice.mjs), one
// small sound file each in public/voice. Such a sentence is heard at once, and the model that
// makes sentences on the device is not needed for it.

const recorded = new Set<string>(names)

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

export const getRecordedUrl = (sentence: string) => `${import.meta.env.BASE_URL}voice/${getRecordedName(sentence)}.mp3`
