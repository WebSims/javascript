import { describe, expect, it } from 'vitest'
import { UNITS } from '@/lessons/lessons'

// What a learner has to know to read a program, and the lesson that teaches it.
const TAUGHT: [name: string, mark: RegExp, lessonId: string][] = [
    ['if', /\bif \(/, 'decisions'],
    ['===', /===/, 'logic'],
    ['&& and ||', /&&|\|\|/, 'logic'],
    ['else if', /\belse if\b/, 'chains'],
    ['a for loop', /\bfor \(let \w+ = /, 'loops'],
    ['%', / % /, 'remainder'],
    ['a while loop', /\bwhile \(/, 'while'],
    ['break', /\bbreak\b/, 'break'],
    ['a function', /\bfunction \w+\(/, 'functions'],
    ['a function with two inputs', /\bfunction \w+\(\w+, /, 'inputs'],
    ['a call inside a call', /\b\w+\(\w+\(/, 'helpers'],
    ['a list', /= \[/, 'lists'],
    ['for...of', /\bfor \(let \w+ of /, 'each'],
    ['a text method', /\.(replace|includes)\(/, 'strings'],
    ['an object', /[=[(,] ?\{ ?\w+: /, 'objects'],
    ['this', /\bthis\./, 'methods'],
    ['const', /\bconst /, 'const'],
    ['a template literal', /\$\{/, 'templates'],
    ['an arrow function', /=>/, 'arrows'],
    ['map and filter', /\.(map|filter)\(/, 'map'],
    ['try and catch', /\btry \{/, 'catch'],
]

// Every step of the path in its order, with the programs it shows.
const getSteps = () => UNITS.flatMap(unit => [
    ...unit.lessons.map(lesson => ({ id: lesson.id, programs: [lesson.code, lesson.challenge.template, lesson.challenge.tiles.join('\n')] })),
    { id: unit.reading?.id ?? '', programs: unit.reading?.cards.map(card => card.code) ?? [] },
    { id: unit.puzzle?.id ?? '', programs: [unit.puzzle?.lines.join('\n') ?? ''] },
    { id: unit.bug?.id ?? '', programs: [unit.bug?.code ?? '', unit.bug?.fix ?? ''] },
    { id: unit.project?.id ?? '', programs: [unit.project?.given ?? '', ...(unit.project?.jobs.map(job => job.how) ?? [])] },
])

describe('the order of the path', () => {
    const steps = getSteps()
    const places = steps.map(step => step.id)

    it.each(TAUGHT)('shows %s only from its lesson on', (_name, mark, lessonId) => {
        const taughtAt = places.indexOf(lessonId)
        expect(taughtAt).toBeGreaterThanOrEqual(0)
        const early = steps.slice(0, taughtAt).filter(step => step.programs.some(program => mark.test(program))).map(step => step.id)
        expect(early).toEqual([])
    })
})
