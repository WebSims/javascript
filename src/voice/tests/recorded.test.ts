import fs from 'fs'
import path from 'path'
import { describe, expect, it } from 'vitest'
import { BUGS } from '@/lessons/bugs'
import { LESSONS } from '@/lessons/lessons'
import { getBugTexts, getLessonTexts, getProjectTexts, getPuzzleTexts, getReadTexts } from '@/lessons/lines'
import { PROJECTS } from '@/lessons/projects'
import { READINGS } from '@/lessons/reads'
import { PUZZLES } from '@/lessons/puzzles'
import names from '@/voice/recorded.json'
import { getRecordedName, isRecorded, setRecordings } from '@/voice/recorded'
import { toSpoken } from '@/voice/speakable'

setRecordings(names)

const folder = path.resolve(import.meta.dirname, '../../../public/voice')
const files = new Set(fs.readdirSync(folder).filter(file => file.endsWith('.mp3')).map(file => file.slice(0, -4)))

// what each lesson, puzzle, bug hunt and project can say
const SAID: [string, string[]][] = [
    ...LESSONS.map((lesson): [string, string[]] => [lesson.title, getLessonTexts(lesson)]),
    ...PUZZLES.map((puzzle): [string, string[]] => [`the puzzle ${puzzle.title}`, getPuzzleTexts(puzzle)]),
    ...BUGS.map((bug): [string, string[]] => [`the bug hunt ${bug.title}`, getBugTexts(bug)]),
    ...READINGS.map((reading): [string, string[]] => [`the reading ${reading.title}`, getReadTexts(reading)]),
    ...PROJECTS.map((project): [string, string[]] => [`the project ${project.title}`, getProjectTexts(project)]),
]

// When one of these fails, a lesson, a puzzle or a bug hunt says something that has no recorded
// voice yet, or a recording is left over. `npm run voice` records what is new and removes what
// is not said.
describe('the recorded voice of the lessons', () => {
    it('gives a sentence the same file name every time', () => {
        expect(getRecordedName('Look up n in memory.')).toBe(getRecordedName('Look up n in memory.'))
        expect(getRecordedName('Look up n in memory.')).not.toBe(getRecordedName('Look up i in memory.'))
        expect(getRecordedName('Look up n in memory.')).toMatch(/^[0-9a-z]{11}$/)
    })

    for (const [title, texts] of SAID) {
        it(`has every sentence of "${title}"`, () => {
            const missing = texts.flatMap(toSpoken).filter(sentence => !isRecorded(sentence) || !files.has(getRecordedName(sentence)))
            expect(missing, 'run `npm run voice` to record these').toEqual([])
        })
    }

    it('keeps no recording that no lesson says', () => {
        const said = new Set(SAID.flatMap(([, texts]) => texts).flatMap(toSpoken).map(getRecordedName))
        expect(names.filter(name => !said.has(name)), 'run `npm run voice` to remove these').toEqual([])
        expect([...files].filter(name => !said.has(name)), 'run `npm run voice` to remove these').toEqual([])
    })
})
