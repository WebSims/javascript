import { ExecStep } from '@/core/types'
import { parseCode, runProgram } from '@/core'
import { getUncaughtError, readVariable } from '@/lessons/beats'
import { Job, Project } from '@/lessons/types'

// Running and judging what a learner wrote for a project. The projects themselves are in
// projects.ts, which stays free of the engine: the page of lessons reads that list.

// What the learner wrote, as the lines of a program: it ends with a new line.
const asLines = (written: string) => written === '' || written.endsWith('\n') ? written : `${written}\n`

// Lines that do every job.
export const getAnswer = (project: Project) => `${project.jobs[project.jobs.length - 1].how}\n`

// The whole program: the given lines, then what the learner wrote.
export const buildProject = (project: Project, written: string) => `${project.given}${asLines(written)}`

// The last step of the second run: the same program with the other given lines. undefined
// when that program can't be read or does not get to an end.
export const runOther = (project: Project, written: string): ExecStep | undefined => {
    try {
        const steps = runProgram(parseCode(`${project.otherGiven}${asLines(written)}`))
        return steps[steps.length - 1]
    } catch {
        return undefined
    }
}

// 'done': right in both runs. 'half': right with the given lines only, so the answer was
// typed in and not worked out. 'open': not right yet, or the code lacks what the job asks for.
export type JobState = 'done' | 'half' | 'open'

export const hasNeeds = (job: Job, written: string) => !job.needs || new RegExp(job.needs.pattern).test(written)

// How far each job is, from the last steps of the two runs.
export const judgeJobs = (project: Project, written: string, lastStep: ExecStep | undefined, otherLastStep: ExecStep | undefined): JobState[] =>
    project.jobs.map(job => {
        if (readVariable(lastStep, job.variable) !== job.equals || !hasNeeds(job, written)) return 'open'
        return readVariable(otherLastStep, job.variable) === job.otherEquals ? 'done' : 'half'
    })

// A job whose variable is not there at the end. `index` counts the jobs from 0.
export const getMissingLine = (index: number, job: Job) => `Job ${index + 1} is not done yet. There is no \`${job.variable}\` with a value at the end.`

// A job that is right with the given lines only: `other` is what the second run gave.
export const getHalfLine = (index: number, job: Job, other: string | undefined) =>
    `Job ${index + 1} works with these numbers only. With other values in the lines at the top, \`${job.variable}\` should end as \`${job.otherEquals}\`, but your program gives \`${other ?? 'nothing'}\`. Your code has to work with any values there.`

// What the learner hears about a run. '' when every job is done.
export const getProjectVerdict = (project: Project, written: string, lastStep: ExecStep | undefined, otherLastStep: ExecStep | undefined): string => {
    const states = judgeJobs(project, written, lastStep, otherLastStep)
    const index = states.findIndex(state => state !== 'done')
    if (index < 0) return ''
    const job = project.jobs[index]
    const value = readVariable(lastStep, job.variable)
    if (states[index] === 'half') return getHalfLine(index, job, readVariable(otherLastStep, job.variable))
    const error = getUncaughtError(lastStep)
    if (error && value !== job.equals) return `Your program stopped with an error. ${error}. Watch it run to see where.`
    if (value === job.equals && job.needs) return job.needs.say
    return value === undefined
        ? getMissingLine(index, job)
        : `Job ${index + 1} is not done yet. Right now \`${job.variable}\` ends as \`${value}\`, not \`${job.equals}\`.`
}
