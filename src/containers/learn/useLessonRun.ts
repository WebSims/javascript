import { useEffect, useMemo, useRef, useState } from 'react'
import { useSimulatorStore } from '@/hooks/useSimulatorStore'
import { Asked, askQuestion, getBeatAt, getBeatSteps, getUncaughtError, isGoalReached, isPickComplete, isPickRight, readVariable } from '@/lessons/beats'
import { XP, getDay, getStreak, useProgress } from '@/lessons/progress'
import { getQuestionKey, gradeAnswer } from '@/lessons/review'
import { playSound } from '@/components/learn/sounds'
import { Beat, Lesson, LessonProgress, Picked } from '@/lessons/types'

// A lesson is watched first, part by part. Then the learner changes its code ("Your turn").
type LessonPhase = 'watch' | 'try'

// What the learner answered to a question. `picked` is null when they asked to be shown.
export type Answer = {
    picked: Picked | null
    isRight: boolean
}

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
    // the answer to the question of each part, by the number of the part
    answers: Record<number, Answer>
    // the question of this part as it is asked in this run, with the answer the engine gives
    asked: Asked | undefined
    // the question of this part still waits for an answer
    isQuestionOpen: boolean
    // The open question is on the card. On a small screen it comes after what the coach says,
    // as a stop of its own: the two don't fit on the card together.
    isAskShown: boolean
    // back to what the coach said before the question
    showTalk: () => void
    // what the learner has picked for it so far, before they check it
    pick: Picked | undefined
    canCheck: boolean
    // goes up every time the learner tries to go on past an open question
    nudges: number
    // right answers in a row
    combo: number
    // points earned in this lesson since the page opened
    earnedXp: number
    // days in a row with a finished lesson
    streak: number
    // the questions the learner got wrong the first time, and how many questions there are
    missed: number[]
    questionCount: number
    // how many answers are wrong right now: these can be practiced
    wrongCount: number
    // the wrong answers are being asked again: the run goes from one of them to the next
    isPracticing: boolean
    progress: LessonProgress | undefined
    changePick: (pick: Picked) => void
    check: () => void
    skipQuestion: () => void
    // checks an open question, else plays on to the next part, or pauses
    proceed: () => void
    jumpTo: (beatIndex: number) => void
    restart: () => void
    // asks the questions that went wrong again
    practice: () => void
    // "Your turn"
    draft: string
    tryState: TryState
    startTry: () => void
    stopTry: () => void
    changeDraft: (code: string) => void
}

const MAIN_FILE = 'src/main.js'
// how long the learner's code has to stay the same before it runs
const TYPING_PAUSE = 350

type LessonRunOptions = {
    // a question is shown apart from what the coach says before it: see `isAskShown`
    asksApart?: boolean
}

// Runs a lesson on top of the simulator: loads its program, holds the player at open questions,
// stops it where a part starts, checks answers against the engine, and keeps what was earned.
export const useLessonRun = (lesson: Lesson, { asksApart = false }: LessonRunOptions = {}): LessonRun => {
    const {
        files, steps, stepsCode, currentStep, totalSteps, isPlaying, isRunning, astError, simulatorError, limitHits,
        initializeFiles, updateFileContent, changeStep, togglePlaying, setStepLimit,
    } = useSimulatorStore()
    const { progress, stats, earn, earnXp } = useProgress()
    const [phase, setPhase] = useState<LessonPhase>('watch')
    const [answers, setAnswers] = useState<Record<number, Answer>>({})
    const [missed, setMissed] = useState<number[]>([])
    const [pick, setPick] = useState<Picked | undefined>(undefined)
    const [combo, setCombo] = useState(0)
    // the points the learner had when the lesson opened
    const [startXp] = useState(stats.xp)
    const [isPracticing, setIsPracticing] = useState(false)
    // the part whose question the learner has gone on to
    const [askedPart, setAskedPart] = useState<number | null>(null)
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
    const questionCount = lesson.beats.filter(item => item.question).length

    // The first question without an answer holds the run at its step.
    const openQuestion = lesson.beats.findIndex((item, position) => item.question && !(position in answers))
    const gate = phase === 'watch' && isReady && openQuestion >= 0 ? beatSteps[openQuestion] : null
    const isQuestionOpen = gate !== null && index === gate

    // In practice the question is all there is to see.
    const isAskShown = isQuestionOpen && (!asksApart || isPracticing || askedPart === beatIndex)

    const asked = useMemo(
        () => isReady && beat.question ? askQuestion(beat.question, steps, stepsCode, beatSteps[beatIndex]) : undefined,
        [isReady, beat, steps, stepsCode, beatSteps, beatIndex],
    )
    const canCheck = isQuestionOpen && !!beat.question && !!asked && isPickComplete(beat.question, pick)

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

    // Watched to the end: a star, and one more when every answer is right by now. The points
    // for the lesson come once, however often its end is reached.
    const hasFinishedRef = useRef(false)
    useEffect(() => {
        if (!isAtEnd || phase !== 'watch') return
        const isSharp = lesson.beats.every((item, position) => !item.question || answers[position]?.isRight)
        earn(lesson.id, { done: true, sharp: isSharp })
        if (!hasFinishedRef.current) earnXp(XP.lesson, true)
        hasFinishedRef.current = true
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isAtEnd, phase])

    const answer = (picked: Picked | null, isRight: boolean) => {
        setAnswers(now => ({ ...now, [beatIndex]: { picked, isRight } }))
        setPick(undefined)
        setCombo(now => isRight ? now + 1 : 0)
        if (!isRight) setMissed(now => now.includes(beatIndex) ? now : [...now, beatIndex])
        if (isRight) earnXp(XP.answer)
        // the question comes back in practice: soon when it went wrong
        gradeAnswer(getQuestionKey(lesson.id, beat.at), isRight)
        playSound(isRight ? 'right' : 'wrong')
    }

    const check = () => {
        if (!canCheck || !asked || pick === undefined) return
        answer(pick, isPickRight(pick, asked.truth))
    }

    const skipQuestion = () => {
        if (isQuestionOpen) answer(null, false)
    }

    const changePick = (picked: Picked) => {
        if (isQuestionOpen) setPick(picked)
    }

    const proceed = () => {
        if (!isReady || isAtEnd) return
        if (isPlaying) {
            togglePlaying(false)
            return
        }
        if (canCheck) {
            check()
            return
        }
        if (isQuestionOpen && !isAskShown) {
            setAskedPart(beatIndex)
            return
        }
        // Practice goes straight to the next question that waits, and to the end after the last.
        if (isPracticing && !isQuestionOpen) {
            if (openQuestion < 0) setIsPracticing(false)
            changeStep(openQuestion < 0 ? totalSteps - 1 : beatSteps[openQuestion])
            return
        }
        // At an open question this only nudges: the context holds the step.
        changeStep(index + 1)
        if (!isQuestionOpen) togglePlaying(true)
    }

    const jumpTo = (target: number) => {
        if (!isReady) return
        togglePlaying(false)
        setPick(undefined)
        changeStep(beatSteps[target])
    }

    const restart = () => {
        togglePlaying(false)
        setAnswers({})
        setMissed([])
        setPick(undefined)
        setCombo(0)
        setIsPracticing(false)
        setAskedPart(null)
        changeStep(0)
    }

    // The questions that went wrong are asked again, from the first of them on.
    const wrong = lesson.beats.map((_, position) => position).filter(position => answers[position] && !answers[position].isRight)
    const practice = () => {
        if (wrong.length === 0) return
        togglePlaying(false)
        setPick(undefined)
        setIsPracticing(true)
        setAnswers(now => Object.fromEntries(Object.entries(now).filter(([, item]) => item.isRight)))
        changeStep(beatSteps[wrong[0]])
    }

    // "Your turn": the learner's code runs a moment after it last changed.
    useEffect(() => {
        if (phase !== 'try' || files[MAIN_FILE] === draft) return
        const timer = setTimeout(() => updateFileContent(MAIN_FILE, draft), TYPING_PAUSE)
        return () => clearTimeout(timer)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [draft, phase])

    const lastStep = steps[steps.length - 1]
    const tryState = useMemo((): TryState => {
        if (astError) return { status: 'broken', message: 'The computer can\'t read this code yet. Is a piece missing, or is one too many?' }
        if (simulatorError) return { status: 'broken', message: simulatorError }
        if (isRunning || stepsCode !== draft) return { status: 'checking' }
        if (isGoalReached(lesson.challenge.goal, lastStep)) return { status: 'reached' }
        const error = getUncaughtError(lastStep)
        if (error) return { status: 'broken', message: `Your program stopped with an error. ${error}. Play it to see where.` }
        return { status: 'not-yet', value: readVariable(lastStep, lesson.challenge.goal.variable) }
    }, [astError, simulatorError, isRunning, stepsCode, draft, lesson, lastStep])

    const hasReachedGoal = phase === 'try' && tryState.status === 'reached'
    useEffect(() => {
        if (!hasReachedGoal) return
        playSound('right')
        if (progress[lesson.id]?.turn) return
        earn(lesson.id, { turn: true })
        earnXp(XP.turn)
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
        asked,
        isQuestionOpen,
        isAskShown,
        showTalk: () => setAskedPart(null),
        pick,
        canCheck,
        nudges: limitHits,
        combo,
        earnedXp: Math.max(0, stats.xp - startXp),
        streak: getStreak(stats, getDay()),
        missed,
        questionCount,
        wrongCount: wrong.length,
        isPracticing,
        progress: progress[lesson.id],
        changePick,
        check,
        skipQuestion,
        proceed,
        jumpTo,
        restart,
        practice,
        draft,
        tryState,
        startTry,
        stopTry,
        changeDraft: setDraft,
    }
}
