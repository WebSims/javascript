import { describe, expect, it } from 'vitest'
import { getRecordedName, getRecordedUrl, isRecorded, setRecordings } from '@/voice/recorded'

// A site that uses the simulator records its sentences under these names. When a name changes,
// every recording such a site has made is lost to it.
describe('the names of recorded sentences', () => {
    it('stay the same from release to release', () => {
        expect(getRecordedName('Look up n in memory.')).toBe('0yiai4ghpgh')
        expect(getRecordedName('Look up i in memory.')).toBe('07if8hj8krx')
    })

    it('are found once the site has named them, in the folder it gave', () => {
        const sentence = 'Look up n in memory.'
        expect(isRecorded(sentence)).toBe(false)
        setRecordings([getRecordedName(sentence)], '/sounds/')
        expect(isRecorded(sentence)).toBe(true)
        expect(isRecorded('Look up i in memory.')).toBe(false)
        expect(getRecordedUrl(sentence)).toBe('/sounds/0yiai4ghpgh.mp3')
    })
})
