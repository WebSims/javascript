import { UNITS } from '@/lessons/lessons'
import { Progress } from '@/lessons/progress'

// The path as one line of things to do: the lessons of a unit, then its puzzle and its bug
// hunt, then the next unit.
export type PathStep = {
    kind: 'lesson' | 'puzzle' | 'bug'
    // what was earned is kept under it
    id: string
    title: string
    // its page
    to: string
    unitNumber: number
}

export const PATH_STEPS: PathStep[] = UNITS.flatMap((unit, index) => {
    const unitNumber = index + 1
    const steps: PathStep[] = unit.lessons.map(lesson => ({ kind: 'lesson', id: lesson.id, title: lesson.title, to: `/learn/${lesson.id}`, unitNumber }))
    if (unit.puzzle) steps.push({ kind: 'puzzle', id: unit.puzzle.id, title: unit.puzzle.title, to: `/learn/puzzle/${unit.id}`, unitNumber })
    if (unit.bug) steps.push({ kind: 'bug', id: unit.bug.id, title: unit.bug.title, to: `/learn/bug/${unit.id}`, unitNumber })
    return steps
})

const isDone = (progress: Progress, step: PathStep) => !!progress[step.id]?.done

// Where to go from a step: the next one. A puzzle or a bug hunt that is solved already is
// passed by, a lesson never is: the learner may want to see it again. undefined at the end.
export const getStepAfter = (id: string, progress: Progress): PathStep | undefined => {
    const from = PATH_STEPS.findIndex(step => step.id === id)
    return PATH_STEPS.slice(from + 1).find(step => step.kind === 'lesson' || !isDone(progress, step))
}

// What to do next: the first thing that is not done after the furthest one that is, so a
// learner who is far along is not sent back to something new early on the path. When all that
// is left lies behind them, the first of that. undefined when everything is done.
export const getNextStep = (progress: Progress): PathStep | undefined => {
    const furthest = PATH_STEPS.map(step => isDone(progress, step)).lastIndexOf(true)
    return PATH_STEPS.slice(furthest + 1).find(step => !isDone(progress, step)) ?? PATH_STEPS.find(step => !isDone(progress, step))
}
