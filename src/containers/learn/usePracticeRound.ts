import { useEffect, useInsertionEffect, useMemo, useRef, useState } from 'react'
import { useSimulatorStore } from '@/hooks/useSimulatorStore'
import { Answer } from '@/containers/learn/useLessonRun'
import { Asked, askQuestion, getAnchorStep, getBeatSteps, isPickComplete, isPickRight } from '@/lessons/beats'
import { REVIEW_LINE, getAnswerLine } from '@/lessons/lines'
import { ReviewItem } from '@/lessons/review'
import { Beat, Picked, Question } from '@/lessons/types'
import { playSound } from '@/components/learn/sounds'
import { useVoice } from '@/voice/useVoice'
import { voice } from '@/voice/voice'

export type PracticeRound = {
    item: ReviewItem
    beat: Beat
    question: Question
    // false until the lesson's program has run and stands where the question is asked
    isReady: boolean
    // the question as it is asked in this run, with the answer the engine gives
    asked: Asked | undefined
    pick: Picked | undefined
    canCheck: boolean
    // undefined until the learner has answered
    answer: Answer | undefined
    isPlaying: boolean
    // the run has shown what the answer says
    hasWatched: boolean
    // goes up every time the learner tries to step past the open question
    nudges: number
    // what the coach says: a word to start with, or what it said in the lesson
    said: string
    isTipShown: boolean
    isTalking: boolean
    replay: () => void
    toggleTip: () => void
    changePick: (pick: Picked) => void
    check: () => void
    skip: () => void
    // plays the run on to where it proves the answer, or pauses it
    watch: () => void
}

const MAIN_FILE = 'src/main.js'

// One question of practice, on top of the simulator: runs the program of its lesson, stands
// where the question is asked, checks the answer against the engine, and can then play the
// run on to where the computer shows the answer.
export const usePracticeRound = (item: ReviewItem, combo: number, onAnswer: (isRight: boolean) => void): PracticeRound => {
    const {
        steps, stepsCode, currentStep, isPlaying, isRunning, limitHits,
        initializeFiles, changeStep, togglePlaying, setStepLimit,
    } = useSimulatorStore()
    const { isOn: canSpeak, speaker } = useVoice()
    const { lesson, beatIndex } = item
    const beat = lesson.beats[beatIndex]
    const question = beat.question as Question
    const [pick, setPick] = useState<Picked | undefined>(undefined)
    const [answer, setAnswer] = useState<Answer | undefined>(undefined)
    const [isTipShown, setIsTipShown] = useState(false)
    const index = currentStep?.index ?? 0

    useEffect(() => {
        initializeFiles({ [MAIN_FILE]: lesson.code })
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])

    const beatSteps = useMemo(() => getBeatSteps(lesson, steps, stepsCode), [lesson, steps, stepsCode])
    const hasRun = beatSteps !== null && !isRunning
    const from = beatSteps?.[beatIndex] ?? 0
    // Where the run has shown the answer: the next part of the lesson, or later when the
    // question is about what memory holds further on.
    const until = useMemo(() => {
        if (!beatSteps) return 0
        const at = question.kind === 'boxes' ? question.at ?? 'end' : question.kind === 'choice' ? question.proof?.at : undefined
        const proof = at ? getAnchorStep(at, steps, stepsCode) : -1
        return Math.max(beatSteps[beatIndex + 1] ?? steps.length - 1, proof)
    }, [beatSteps, beatIndex, question, steps, stepsCode])

    // The run goes to where the question is asked, and is held there until the answer. Then it
    // can go on as far as the proof.
    const isReady = hasRun
    const hasArrivedRef = useRef(false)
    useEffect(() => {
        if (!isReady) return
        if (!hasArrivedRef.current) changeStep(from)
        hasArrivedRef.current = true
        setStepLimit(answer ? until : from)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isReady, answer, from, until])

    const asked = useMemo(
        () => beatSteps ? askQuestion(question, steps, stepsCode, from) : undefined,
        [beatSteps, question, steps, stepsCode, from],
    )
    const isOpen = isReady && !answer
    const canCheck = isOpen && !!asked && isPickComplete(question, pick)
    const said = isTipShown ? beat.say : REVIEW_LINE

    // The coach asks the question out loud, when the voice is on. A lesson's lines are recorded.
    const line = isTipShown ? beat.say : `${REVIEW_LINE} ${question.ask}`
    const live = useRef({ line })
    useInsertionEffect(() => {
        live.current = { line }
    })
    useEffect(() => {
        voice.setInLesson(true)
        return () => voice.setInLesson(false)
    }, [])
    useEffect(() => {
        if (!canSpeak || !isReady || answer) return
        void voice.say(line, 'coach')
        voice.prepare('coach', [question.why])
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [canSpeak, isReady, isTipShown])

    const give = (picked: Picked | null, isRight: boolean) => {
        const given = { picked, isRight }
        setAnswer(given)
        setIsTipShown(false)
        playSound(isRight ? 'right' : 'wrong')
        if (canSpeak) void voice.say(getAnswerLine(question, asked, given, isRight ? combo + 1 : 0), 'coach')
        onAnswer(isRight)
    }

    const watch = () => {
        if (!isReady || !answer) return
        if (isPlaying) {
            togglePlaying(false)
            return
        }
        // from the question again when it was watched to the end
        changeStep(index >= until ? from : index + 1)
        togglePlaying(true)
    }

    return {
        item,
        beat,
        question,
        isReady,
        asked,
        pick,
        canCheck,
        answer,
        isPlaying,
        hasWatched: !!answer && index >= until,
        nudges: limitHits,
        said,
        isTipShown,
        isTalking: speaker === 'coach',
        replay: () => void voice.say(live.current.line, 'coach'),
        toggleTip: () => setIsTipShown(now => !now),
        changePick: picked => {
            if (isOpen) setPick(picked)
        },
        check: () => {
            if (canCheck && asked && pick !== undefined) give(pick, isPickRight(pick, asked.truth))
        },
        skip: () => {
            if (isOpen) give(null, false)
        },
        watch,
    }
}
