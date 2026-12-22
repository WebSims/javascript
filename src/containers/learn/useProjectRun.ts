import { useEffect, useMemo, useState } from 'react'
import { useSimulatorStore } from '@/hooks/useSimulatorStore'
import { getStopLine, getUncaughtError } from '@/lessons/beats'
import { XP, useProgress } from '@/lessons/progress'
import { JobState, buildProject, getAnswer, getProjectVerdict, judgeJobs, runOther } from '@/lessons/projectJobs'
import { Project } from '@/lessons/types'
import { playSound } from '@/components/learn/sounds'

export type ProjectRun = {
    project: Project
    // the lines the learner wrote, below the given ones
    written: string
    write: (code: string) => void
    // false until the learner has run a program: there is nothing on the canvas before
    hasRun: boolean
    // 'writing': the code was changed since the last run. 'broken': the last run could not be
    // read, or it stopped with an error. 'not-yet': it ran, and a job is left.
    status: 'writing' | 'checking' | 'broken' | 'not-yet' | 'solved'
    // how far each job was at the last run
    jobs: JobState[]
    // the job to do next, as a place in `project.jobs`: the first one that is not done. -1 when all are.
    nextJob: number
    // what to tell the learner about the last run. '' when there is nothing to say.
    verdict: string
    // the last program can't be read at all
    isUnreadable: boolean
    // it was solved before this visit
    wasSolved: boolean
    // how much help shows for the next job
    help: 'none' | 'hint' | 'how'
    moreHelp: () => void
    // runs the program as it is written now
    check: () => void
    // writes a program that does every job
    solve: () => void
    startOver: () => void
}

const MAIN_FILE = 'src/main.js'
const DRAFTS_KEY = 'learnProjects'

// What the learner wrote in each project so far: it is there again when they come back.
const readDrafts = (): Record<string, string> => {
    try {
        const saved = JSON.parse(localStorage.getItem(DRAFTS_KEY) || '{}')
        return saved && typeof saved === 'object' ? saved : {}
    } catch {
        return {}
    }
}

const saveDraft = (id: string, written: string) => {
    try {
        localStorage.setItem(DRAFTS_KEY, JSON.stringify({ ...readDrafts(), [id]: written }))
    } catch {
        // The code then lasts for this visit only.
    }
}

const NO_JOBS: JobState[] = []

// A project on top of the simulator: keeps what the learner writes, runs it when they ask,
// and lets the engine say which jobs the program does.
export const useProjectRun = (project: Project): ProjectRun => {
    const { steps, stepsCode, isRunning, astError, simulatorError, initializeFiles, changeStep, togglePlaying } = useSimulatorStore()
    const { progress, earn, earnXp } = useProgress()
    const [written, setWritten] = useState(() => {
        const draft = readDrafts()[project.id]
        return typeof draft === 'string' ? draft : ''
    })
    // the lines that were run last
    const [checked, setChecked] = useState<string | null>(null)
    const [wasSolved] = useState(!!progress[project.id]?.done)
    const [help, setHelp] = useState<ProjectRun['help']>('none')

    const code = checked === null ? null : buildProject(project, checked)
    const hasSteps = code !== null && !isRunning && !astError && !simulatorError && stepsCode === code
    const lastStep = hasSteps ? steps[steps.length - 1] : undefined
    // The second run, with other values in the given lines, is made here and never shown.
    const otherLastStep = useMemo(() => checked !== null && lastStep ? runOther(project, checked) : undefined, [project, checked, lastStep])

    const judged = useMemo(
        () => checked !== null && lastStep ? judgeJobs(project, checked, lastStep, otherLastStep) : null,
        [project, checked, lastStep, otherLastStep],
    )
    // While a program runs, or when it can't be read, the jobs stay as the run before left
    // them: the ticks and the help for the next job don't jump.
    const [kept, setKept] = useState(NO_JOBS)
    if (judged && judged !== kept) setKept(judged)
    const jobs = judged ?? kept
    // A program the simulator had to stop has no end, so it has not done its jobs.
    const stop = getStopLine(lastStep)
    const isSolved = !stop && !!judged && judged.every(job => job === 'done')
    const firstOpen = jobs.findIndex(job => job !== 'done')
    const nextJob = jobs.length === 0 ? 0 : firstOpen

    const getRunStatus = (): ProjectRun['status'] => {
        if (checked === null) return 'writing'
        if (astError || simulatorError) return 'broken'
        if (!hasSteps) return 'checking'
        if (isSolved) return 'solved'
        return stop || getUncaughtError(lastStep) ? 'broken' : 'not-yet'
    }
    const runStatus = getRunStatus()
    // A solved project stays solved. Any other verdict is about the code as it was run.
    const status = runStatus === 'solved' || written === checked ? runStatus : 'writing'

    const getVerdict = () => {
        if (checked === null || runStatus === 'checking' || runStatus === 'solved') return ''
        if (astError) return 'The computer can\'t read this code yet. Is a piece missing, or is one too many? Look for a `{` without its `}`, or a name with a typing mistake.'
        if (simulatorError) return simulatorError
        if (stop) return stop
        return getProjectVerdict(project, checked, lastStep, otherLastStep)
    }
    const verdict = getVerdict()

    // "Run my program" runs it: the new run plays from its first step.
    useEffect(() => {
        if (code !== null && stepsCode === code && steps.length > 0) togglePlaying(true)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [steps])

    useEffect(() => {
        if (runStatus === 'not-yet' || runStatus === 'broken') playSound('wrong')
        if (runStatus !== 'solved') return
        playSound('right')
        if (progress[project.id]?.done) return
        earn(project.id, { done: true })
        // a solved project counts for the day, like a finished lesson
        earnXp(XP.project, true)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [runStatus, checked])

    // The help is for one job: the next job starts without it.
    const [helpedJob, setHelpedJob] = useState(nextJob)
    if (helpedJob !== nextJob) {
        setHelpedJob(nextJob)
        setHelp('none')
    }

    const write = (next: string) => {
        setWritten(next)
        saveDraft(project.id, next)
    }

    const run = (lines: string) => {
        const program = buildProject(project, lines)
        // the same program once more: it has run already, so it only plays again
        if (lines === checked && stepsCode === program) {
            changeStep(0)
            togglePlaying(true)
            return
        }
        setChecked(lines)
        initializeFiles({ [MAIN_FILE]: program })
    }

    return {
        project,
        written,
        write,
        hasRun: checked !== null,
        status,
        jobs,
        nextJob,
        verdict,
        isUnreadable: checked !== null && !!astError,
        wasSolved,
        help,
        moreHelp: () => setHelp(help === 'none' ? 'hint' : 'how'),
        check: () => run(written),
        solve: () => write(getAnswer(project)),
        startOver: () => write(''),
    }
}
