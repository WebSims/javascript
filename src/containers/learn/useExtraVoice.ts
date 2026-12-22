import { useEffect, useRef } from 'react'
import { useSimulatorStore } from '@/hooks/useSimulatorStore'
import { BugRun } from '@/containers/learn/useBugRun'
import { ProjectRun } from '@/containers/learn/useProjectRun'
import { PuzzleRun } from '@/containers/learn/usePuzzleRun'
import { ReadRun } from '@/containers/learn/useReadRun'
import { HUNT_LINE, READ_QUESTION, SOLVED_LINE, getFixVerdict, getMissLine, getPuzzleVerdict, getReadLead, getReadVerdict } from '@/lessons/lines'
import { voice } from '@/voice/voice'

export type ExtraVoice = {
    // says what was said last once more
    replay: () => void
}

// The voice of a reading, a puzzle, a bug hunt or a project, when the voice is on. What they say is recorded, like
// the lessons, so here the voice never asks for the model: see voice.setInLesson.
const useExtraVoice = () => {
    const { holdPlayer, togglePlaying } = useSimulatorStore()
    const lastRef = useRef('')

    useEffect(() => {
        voice.setInLesson(true, false)
        return () => {
            voice.setInLesson(false)
            voice.hush()
        }
    }, [])

    // One voice speaks at a time, so a line never talks over the steps of a program that plays.
    // `holds`: for a program that was just run. The player waits until the line is said, then
    // plays, and the steps are read out. Any other line pauses the player.
    const say = (text: string, holds = false) => {
        if (!text) return
        lastRef.current = text
        if (!voice.getState().isOn) return
        if (holds) holdPlayer(true)
        else togglePlaying(false)
        void voice.say(text, 'coach').then(() => {
            if (holds) holdPlayer(false)
        })
    }

    return { say, replay: () => say(lastRef.current) }
}

// A puzzle says its task, its hint when the learner asks for it, and how each run went.
export const usePuzzleVoice = (run: PuzzleRun): ExtraVoice => {
    const { say, replay } = useExtraVoice()
    const { puzzle, status, tryState, isUnreadable, isHintShown } = run

    useEffect(() => {
        say(puzzle.task)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])

    useEffect(() => {
        if (isHintShown) say(puzzle.hint)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isHintShown])

    useEffect(() => {
        if (status === 'reached') say(`${SOLVED_LINE} ${puzzle.learned}`, true)
        else if (status === 'broken' || status === 'not-yet') say(getPuzzleVerdict(tryState, isUnreadable), true)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [status])

    return { replay }
}

// A bug hunt says its story, its hint, what it thinks of the line the learner blames, and
// how the program does with each fix.
export const useBugVoice = (run: BugRun): ExtraVoice => {
    const { say, replay } = useExtraVoice()
    const { bug, phase, missedLine, triedFix, tryState, isHintShown } = run
    const fixStatus = triedFix === null ? null : tryState.status

    useEffect(() => {
        say(`${bug.story} ${HUNT_LINE}`)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])

    useEffect(() => {
        if (isHintShown) say(bug.hint)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isHintShown])

    useEffect(() => {
        if (missedLine !== null) say(getMissLine(missedLine))
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [missedLine])

    useEffect(() => {
        if (phase === 'fix') say(bug.found)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [phase])

    useEffect(() => {
        if (triedFix === null) return
        if (fixStatus === 'reached') say(`${SOLVED_LINE} ${bug.learned}`, true)
        else if (fixStatus === 'broken' || fixStatus === 'not-yet') say(getFixVerdict(triedFix, tryState), true)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [fixStatus, triedFix])

    return { replay }
}

// A reading asks what each program is for, says how the answer did before the run shows it,
// and what the reading taught at its end.
export const useReadVoice = (run: ReadRun): ExtraVoice => {
    const { say, replay } = useExtraVoice()
    const { reading, card, phase, turn, isAgain, isRight } = run

    useEffect(() => {
        if (phase === 'ask') say(`${getReadLead(turn, isAgain)} ${READ_QUESTION}`)
        else if (phase === 'told') say(getReadVerdict(card, isRight), true)
        else say(`${SOLVED_LINE} ${reading.learned}`)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [phase, turn])

    return { replay }
}

// A project says what it is for and its first job, then after each run how it went and which
// job is next, and its hint when the learner asks for it.
export const useProjectVoice = (run: ProjectRun): ExtraVoice => {
    const { say, replay } = useExtraVoice()
    const { project, status, verdict, nextJob, help } = run

    useEffect(() => {
        say(`${project.task} ${project.jobs[0].say}`)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])

    useEffect(() => {
        if (help === 'hint') say(project.jobs[nextJob]?.hint ?? '')
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [help])

    useEffect(() => {
        if (status === 'solved') say(`${SOLVED_LINE} ${project.learned}`, true)
        else if (status === 'broken' || status === 'not-yet') say(verdict, true)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [status, verdict])

    return { replay }
}
