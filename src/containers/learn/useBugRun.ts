import { useEffect, useMemo, useState } from 'react'
import { useSimulatorStore } from '@/hooks/useSimulatorStore'
import { TryState, getTryState } from '@/lessons/beats'
import { fixProgram, getBugLines, getFixes } from '@/lessons/bugs'
import { XP, useProgress } from '@/lessons/progress'
import { BugHunt } from '@/lessons/types'
import { playSound } from '@/components/learn/sounds'

export type BugRun = {
    bug: BugHunt
    lines: string[]
    fixes: string[]
    // 'hunt': which line is wrong? 'fix': which line fixes it? 'solved': the fixed program does its job
    phase: 'hunt' | 'fix' | 'solved'
    isPlaying: boolean
    // the line the learner has tapped, before they check it
    pickedLine: number | undefined
    // the last line they checked that was not the wrong one, or null
    missedLine: number | null
    pickedFix: string | undefined
    // the fix that runs now, or null when none was tried yet
    triedFix: string | null
    // how the program with that fix did
    tryState: TryState
    // it was solved before this visit
    wasSolved: boolean
    isHintShown: boolean
    showHint: () => void
    // plays the program from where it is, or from its start when it is at its end, or pauses it
    play: () => void
    pickLine: (line: number) => void
    checkLine: () => void
    pickFix: (fix: string) => void
    tryFix: () => void
    // shows the wrong line, or picks the line that fixes it
    reveal: () => void
}

const MAIN_FILE = 'src/main.js'

// A bug hunt on top of the simulator: runs the program with its bug, checks the line the
// learner blames, then runs the program with the fix they pick and lets the engine judge it.
export const useBugRun = (bug: BugHunt): BugRun => {
    const { steps, stepsCode, currentStep, totalSteps, isPlaying, isRunning, astError, simulatorError, initializeFiles, changeStep, togglePlaying } = useSimulatorStore()
    const { progress, earn, earnXp } = useProgress()
    const fixes = useMemo(() => getFixes(bug), [bug])
    const [pickedLine, setPickedLine] = useState<number | undefined>(undefined)
    const [missedLine, setMissedLine] = useState<number | null>(null)
    const [hasFound, setHasFound] = useState(false)
    const [pickedFix, setPickedFix] = useState<string | undefined>(undefined)
    const [triedFix, setTriedFix] = useState<string | null>(null)
    const [wasSolved] = useState(!!progress[bug.id]?.done)
    const [isHintShown, setIsHintShown] = useState(false)
    const draft = triedFix === null ? bug.code : fixProgram(bug, triedFix)

    useEffect(() => {
        initializeFiles({ [MAIN_FILE]: bug.code })
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])

    const tryState = useMemo(
        () => getTryState({ draft, astError, simulatorError, isRunning, steps, stepsCode }, bug.goals),
        [draft, astError, simulatorError, isRunning, steps, stepsCode, bug],
    )
    const isSolved = triedFix !== null && tryState.status === 'reached'
    const phase = isSolved ? 'solved' : hasFound ? 'fix' : 'hunt'
    // the program as it is written: with its bug, or with the fix once that works
    const lines = useMemo(() => getBugLines(isSolved ? { ...bug, code: draft } : bug), [bug, isSolved, draft])

    // A program with a fix plays as soon as it has run: the learner asked to try it.
    useEffect(() => {
        if (triedFix !== null && stepsCode === draft && steps.length > 0) togglePlaying(true)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [steps])

    const fixStatus = triedFix === null ? null : tryState.status
    useEffect(() => {
        if (fixStatus === 'not-yet' || fixStatus === 'broken') playSound('wrong')
        if (fixStatus !== 'reached') return
        playSound('right')
        if (progress[bug.id]?.done) return
        earn(bug.id, { done: true })
        // a solved bug hunt counts for the day, like a finished lesson
        earnXp(XP.bug, true)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [fixStatus])

    const find = () => {
        setHasFound(true)
        setPickedLine(bug.line)
        setMissedLine(null)
        togglePlaying(false)
    }

    const tryFix = (fix: string | undefined) => {
        if (fix === undefined || phase !== 'fix') return
        // the same fix once more: it has run already, so it only plays again
        if (fix === triedFix && stepsCode === draft) {
            changeStep(0)
            togglePlaying(true)
            return
        }
        setTriedFix(fix)
        initializeFiles({ [MAIN_FILE]: fixProgram(bug, fix) })
    }

    return {
        bug,
        lines,
        fixes,
        phase,
        isPlaying,
        pickedLine,
        missedLine,
        pickedFix,
        triedFix,
        tryState,
        wasSolved,
        isHintShown,
        showHint: () => setIsHintShown(true),
        play: () => {
            if (isPlaying) {
                togglePlaying(false)
                return
            }
            if ((currentStep?.index ?? 0) >= totalSteps - 1) changeStep(0)
            togglePlaying(true)
        },
        pickLine: line => {
            if (phase === 'hunt') setPickedLine(line)
        },
        checkLine: () => {
            if (phase !== 'hunt' || pickedLine === undefined) return
            if (pickedLine === bug.line) {
                playSound('right')
                find()
                return
            }
            playSound('wrong')
            setMissedLine(pickedLine)
            setPickedLine(undefined)
        },
        pickFix: fix => {
            if (phase === 'fix') setPickedFix(fix)
        },
        tryFix: () => tryFix(pickedFix),
        reveal: () => {
            if (phase === 'hunt') find()
            else if (phase === 'fix') setPickedFix(bug.fix)
        },
    }
}
