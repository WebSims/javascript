import { describe, expect, it } from 'vitest'
import { runEngine } from '@/lessons/tests/run'
import { BUGS } from '@/lessons/bugs'
import { LESSONS, UNITS } from '@/lessons/lessons'
import { getProjectTexts } from '@/lessons/lines'
import { buildProject, getAnswer, getHalfLine, getMissingLine, getProjectVerdict, judgeJobs, runOther } from '@/lessons/projectJobs'
import { PROJECTS } from '@/lessons/projects'
import { PUZZLES } from '@/lessons/puzzles'
import { Project } from '@/lessons/types'

// How the jobs of a project stand with these lines, and what the learner is told.
const tryLines = (project: Project, written: string) => {
    const steps = runEngine(buildProject(project, written))
    const lastStep = steps[steps.length - 1]
    const otherLastStep = runOther(project, written)
    return { jobs: judgeJobs(project, written, lastStep, otherLastStep), verdict: getProjectVerdict(project, written, lastStep, otherLastStep) }
}

describe('the projects', () => {
    // The other values of the test scores hold a 60, so a `>` in place of `>=` is found.
    it('find a wrong edge with the second run, not only a typed-in answer', () => {
        const project = PROJECTS.find(item => item.id === 'project-modern')!
        const { jobs, verdict } = tryLines(project, 'const passed = scores.filter(n => n > 60)\n')
        expect(jobs).toEqual(['half', 'open', 'open'])
        expect(verdict).toBe(getHalfLine(0, project.jobs[0], '[80, 65, 99]'))
        expect(verdict).toContain('Your code has to work with any values there.')
        expect(tryLines(project, 'const passed = [75, 90]\n').verdict).toBe(project.jobs[0].needs?.say)
    })

    it('come after the lessons of a unit, each with an id of its own', () => {
        expect(UNITS.map(unit => unit.project?.id)).toEqual(['project-values', 'project-choices', 'project-flow', 'project-functions', 'project-data', 'project-objects', 'project-modern', 'project-deeper'])
        const ids = [...LESSONS, ...PUZZLES, ...BUGS, ...PROJECTS].map(item => item.id)
        expect(new Set(ids).size).toBe(ids.length)
    })
})

describe.each(PROJECTS)('project $id', project => {
    const answer = getAnswer(project)

    it('fits a phone: short lines, a few jobs', () => {
        const lines = [project.given, project.otherGiven, ...project.jobs.map(job => job.how)].flatMap(code => code.split('\n'))
        expect(Math.max(...lines.map(line => line.length))).toBeLessThanOrEqual(36)
        expect(project.jobs.length).toBeGreaterThanOrEqual(3)
        expect(project.jobs.length).toBeLessThanOrEqual(4)
        expect(new Set(project.jobs.map(job => job.variable)).size).toBe(project.jobs.length)
    })

    it('has given lines that make the same boxes with other values', () => {
        const names = (code: string) => [...code.matchAll(/^(?:let|const) (\w+) = /gm)].map(match => match[1])
        expect(names(project.given).length).toBeGreaterThan(0)
        expect(names(project.otherGiven)).toEqual(names(project.given))
        expect(project.otherGiven).not.toBe(project.given)
        expect(project.given.endsWith('\n')).toBe(true)
        expect(project.otherGiven.split('\n').length).toBe(project.given.split('\n').length)
    })

    it('starts with every job open', () => {
        const { jobs, verdict } = tryLines(project, '')
        expect(jobs).toEqual(project.jobs.map(() => 'open'))
        expect(verdict).toBe(getMissingLine(0, project.jobs[0]))
    })

    it('shows for each job lines that do it and the jobs before it', () => {
        project.jobs.forEach((job, index) => {
            const { jobs, verdict } = tryLines(project, job.how)
            expect(jobs.slice(0, index + 1)).toEqual(project.jobs.slice(0, index + 1).map(() => 'done'))
            expect(jobs.slice(index + 1)).toEqual(project.jobs.slice(index + 1).map(() => 'open'))
            expect(verdict).toBe(index + 1 < project.jobs.length ? getMissingLine(index + 1, project.jobs[index + 1]) : '')
        })
        expect(tryLines(project, answer).jobs).toEqual(project.jobs.map(() => 'done'))
    })

    // The second run, with other values in the given lines, is what makes the learner work an
    // answer out. Most jobs have to tell the two apart.
    it('does not take answers that are typed in', () => {
        const typed = project.jobs.map(job => `let ${job.variable} = ${job.equals}`).join('\n')
        const { jobs, verdict } = tryLines(project, typed)
        const told = project.jobs.filter(job => job.equals !== job.otherEquals)
        expect(told.length).toBeGreaterThanOrEqual(project.jobs.length - 1)
        expect(jobs.filter(state => state === 'half').length + jobs.filter(state => state === 'open').length).toBeGreaterThanOrEqual(told.length)
        expect(jobs.every(state => state === 'done')).toBe(false)
        const first = jobs.findIndex(state => state !== 'done')
        const job = project.jobs[first]
        expect(verdict).toBe(jobs[first] === 'half' ? getHalfLine(first, job, job.equals) : job.needs?.say)
    })

    it('says what stopped a program that has an error', () => {
        const { verdict } = tryLines(project, 'let oops = nothingHere + 1')
        expect(verdict).toBe('Your program stopped with an error. ReferenceError: nothingHere is not defined. Watch it run to see where.')
    })

    // The voice of a project is recorded, so what it can say has to be known ahead.
    it('knows what it says', () => {
        const texts = getProjectTexts(project)
        expect(texts).toEqual(expect.arrayContaining([project.task, project.learned, ...project.jobs.flatMap(job => [job.say, job.hint])]))
        expect(texts).toContain(tryLines(project, '').verdict)
        expect(texts).toContain(tryLines(project, project.jobs.map(job => `let ${job.variable} = ${job.equals}`).join('\n')).verdict)
    })
})
