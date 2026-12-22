import { UNITS } from '@/lessons/lessons'
import { Progress } from '@/lessons/progress'

// The path as one line of things to do: the lessons of a unit, then its reading, its puzzle,
// its bug hunt and its project, then the next unit.
export type PathStep = {
    kind: 'lesson' | 'read' | 'puzzle' | 'bug' | 'project'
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
    if (unit.reading) steps.push({ kind: 'read', id: unit.reading.id, title: unit.reading.title, to: `/learn/read/${unit.id}`, unitNumber })
    if (unit.puzzle) steps.push({ kind: 'puzzle', id: unit.puzzle.id, title: unit.puzzle.title, to: `/learn/puzzle/${unit.id}`, unitNumber })
    if (unit.bug) steps.push({ kind: 'bug', id: unit.bug.id, title: unit.bug.title, to: `/learn/bug/${unit.id}`, unitNumber })
    if (unit.project) steps.push({ kind: 'project', id: unit.project.id, title: unit.project.title, to: `/learn/project/${unit.id}`, unitNumber })
    return steps
})

// The address of the list of lessons, open at one step of the path: where a step's own way out leads,
// so the learner lands beside what they left and not at the top of a long page.
export const getPathPlace = (id: string) => ({ pathname: '/learn', hash: `#${id}` })

const isDone = (progress: Progress, step: PathStep) => !!progress[step.id]?.done

// Where to go from a step: the next one. A reading, a puzzle, a bug hunt or a project that is solved
// already is passed by, a lesson never is: the learner may want to see it again. undefined at the end.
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
