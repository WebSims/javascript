import { useEffect, useMemo, useRef, useState } from 'react'
import { useSimulatorStore } from '@/hooks/useSimulatorStore'
import { getBeatAt, getBeatSteps, getUncaughtError, isGoalReached, readVariable } from '@/lessons/beats'
import { useProgress } from '@/lessons/progress'
import { Beat, Lesson, LessonProgress } from '@/lessons/types'

// A lesson is watched first, part by part. Then the learner changes its code ("Your turn").
export type LessonPhase = 'watch' | 'try'

// How the learner's own code is doing.
export type TryState =
    | { status: 'checking' }
    | { status: 'broken', message: string }
    | { status: 'reached' }
    // `value` is what the goal's variable holds at the end, or undefined when there is none
    | { status: 'not-yet', value: string | undefined }

export type LessonRun = {
    lesson: Lesson
    phase: LessonPhase
    // false until the lesson's program has run
    isReady: boolean
    beatIndex: number
    beat: Beat
    // the step each part starts at
    beatSteps: number[]
    isAtEnd: boolean
    isPlaying: boolean
    // What the learner picked for the question of each part. null: skipped.
    answers: Record<number, string | null>
    // the question of this part still waits for an answer
    isQuestionOpen: boolean
    // goes up every time the learner tries to go on past an open question
    nudges: number
    progress: LessonProgress | undefined
    choose: (choice: string) => void
    skipQuestion: () => void
    // plays on to the next part, or pauses
    proceed: () => void
    jumpTo: (beatIndex: number) => void
    restart: () => void
    // "Your turn"
    draft: string
    tryState: TryState
    startTry: () => void
    stopTry: () => void
    changeDraft: (code: string) => void
}

const MAIN_FILE = 'src/main.js'
// how long the learner has to stop typing before their code runs
const TYPING_PAUSE = 350

// Runs a lesson on top of the simulator: loads its program, holds the player at open questions,
// stops it where a part starts, and keeps what the learner earned.
export const useLessonRun = (lesson: Lesson): LessonRun => {
    const {
        files, steps, stepsCode, currentStep, totalSteps, isPlaying, isRunning, astError, simulatorError, limitHits,
        initializeFiles, updateFileContent, changeStep, togglePlaying, setStepLimit,
    } = useSimulatorStore()
    const { progress, earn } = useProgress()
    const [phase, setPhase] = useState<LessonPhase>('watch')
    const [answers, setAnswers] = useState<Record<number, string | null>>({})
    const [draft, setDraft] = useState(lesson.code)
    const index = currentStep?.index ?? 0

    useEffect(() => {
        initializeFiles({ [MAIN_FILE]: lesson.code })
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [lesson])

    const foundSteps = useMemo(() => getBeatSteps(lesson, steps, stepsCode), [lesson, steps, stepsCode])
    const isReady = foundSteps !== null && !isRunning
    const beatSteps = useMemo(() => foundSteps ?? lesson.beats.map(() => 0), [foundSteps, lesson])
    const beatIndex = isReady ? getBeatAt(beatSteps, index) : 0
    const beat = lesson.beats[beatIndex]
    const isAtEnd = isReady && index === totalSteps - 1

    // The first question without an answer holds the run at its step.
    const openQuestion = lesson.beats.findIndex((item, position) => item.question && !(position in answers))
    const gate = phase === 'watch' && isReady && openQuestion >= 0 ? beatSteps[openQuestion] : null
    const isQuestionOpen = gate !== null && index === gate

    useEffect(() => {
        setStepLimit(gate)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [gate])

    // The player stops where a part starts, like a video that stops at its chapters. Only a step
    // it arrives at stops it: from a stop, the learner plays on.
    const arrivedAtRef = useRef(index)
    useEffect(() => {
        const hasArrived = arrivedAtRef.current !== index
        arrivedAtRef.current = index
        if (hasArrived && isPlaying && phase === 'watch' && isReady && index > 0 && beatSteps.includes(index)) togglePlaying(false)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [index, isPlaying, phase, isReady, beatSteps])

    // Watched to the end: a star, and one more when every answer was right.
    const hasEarnedRef = useRef(false)
    useEffect(() => {
        if (!isAtEnd || phase !== 'watch' || hasEarnedRef.current) return
        hasEarnedRef.current = true
        const isSharp = lesson.beats.every((item, position) => !item.question || answers[position] === item.question.answer)
        earn(lesson.id, { done: true, sharp: isSharp })
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isAtEnd, phase])

    const choose = (choice: string) => {
        if (!isQuestionOpen) return
        setAnswers(now => ({ ...now, [beatIndex]: choice }))
    }

    const skipQuestion = () => {
        if (!isQuestionOpen) return
        setAnswers(now => ({ ...now, [beatIndex]: null }))
    }

    const proceed = () => {
        if (!isReady || isAtEnd) return
        if (isPlaying) {
            togglePlaying(false)
            return
        }
        // At an open question this only nudges: the context holds the step.
        changeStep(index + 1)
        if (!isQuestionOpen) togglePlaying(true)
    }

    const jumpTo = (target: number) => {
        if (!isReady) return
        togglePlaying(false)
        changeStep(beatSteps[target])
    }

    const restart = () => {
        togglePlaying(false)
        setAnswers({})
        hasEarnedRef.current = false
        changeStep(0)
    }

    // "Your turn": the learner's code runs a moment after they stop typing.
    useEffect(() => {
        if (phase !== 'try' || files[MAIN_FILE] === draft) return
        const timer = setTimeout(() => updateFileContent(MAIN_FILE, draft), TYPING_PAUSE)
        return () => clearTimeout(timer)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [draft, phase])

    const lastStep = steps[steps.length - 1]
    const tryState = useMemo((): TryState => {
        if (astError) return { status: 'broken', message: 'The computer can\'t read this code yet. Look for a missing quote, bracket or brace.' }
        if (simulatorError) return { status: 'broken', message: simulatorError }
        if (isRunning || stepsCode !== draft) return { status: 'checking' }
        if (isGoalReached(lesson.challenge.goal, lastStep)) return { status: 'reached' }
        const error = getUncaughtError(lastStep)
        if (error) return { status: 'broken', message: `Your program stopped with an error. ${error}. Play it to see where.` }
        return { status: 'not-yet', value: readVariable(lastStep, lesson.challenge.goal.variable) }
    }, [astError, simulatorError, isRunning, stepsCode, draft, lesson, lastStep])

    const hasReachedGoal = phase === 'try' && tryState.status === 'reached'
    useEffect(() => {
        if (!hasReachedGoal || progress[lesson.id]?.turn) return
        earn(lesson.id, { turn: true })
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [hasReachedGoal])

    const startTry = () => {
        togglePlaying(false)
        setPhase('try')
    }

    const stopTry = () => {
        setDraft(lesson.code)
        updateFileContent(MAIN_FILE, lesson.code)
        setPhase('watch')
    }

    return {
        lesson,
        phase,
        isReady,
        beatIndex,
        beat,
        beatSteps,
        isAtEnd,
        isPlaying,
        answers,
        isQuestionOpen,
        nudges: limitHits,
        progress: progress[lesson.id],
        choose,
        skipQuestion,
        proceed,
        jumpTo,
        restart,
        draft,
        tryState,
        startTry,
        stopTry,
        changeDraft: setDraft,
    }
}
