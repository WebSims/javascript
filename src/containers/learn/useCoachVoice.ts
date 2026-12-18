import { useEffect, useRef } from 'react'
import { useSimulatorStore } from '@/hooks/useSimulatorStore'
import { LessonRun } from '@/containers/learn/useLessonRun'
import { useVoice } from '@/voice/useVoice'
import { voice } from '@/voice/voice'

export type CoachVoice = {
    // the coach is heard right now
    isTalking: boolean
    // says what the coach says now once more
    replay: () => void
}

// The coach of a lesson says its lines out loud, when the voice is on: what a part is about and
// its question when the run gets there, and how an answer went. Between the parts, the voice
// reads the steps.
export const useCoachVoice = (run: LessonRun, said: string): CoachVoice => {
    const { currentStep } = useSimulatorStore()
    const { isReady: canSpeak, speaker } = useVoice()
    const { lesson, phase, beat, beatIndex, beatSteps, isReady, isQuestionOpen, answers, tryState } = run
    const { question } = beat
    const picked = answers[beatIndex]
    const index = currentStep?.index ?? 0

    // The coach speaks where a part starts. On the steps after it, the steps are read out.
    const isAtStart = phase === 'try' || index === beatSteps[beatIndex]
    const line = phase === 'try' ? `${said} ${lesson.challenge.task}`
        : question && isQuestionOpen ? `${said} ${question.ask}`
        : said
    const place = `${phase}:${beatIndex}:${isAtStart}`

    const live = useRef({ line })
    live.current = { line }
    const spokenRef = useRef<string | null>(null)

    useEffect(() => {
        if (!canSpeak || !isReady) {
            spokenRef.current = null
            return
        }
        if (spokenRef.current === place) return
        spokenRef.current = place
        if (!isAtStart) return
        void voice.say(line, 'coach')

        // What comes after this line is made while it is heard.
        const next = lesson.beats[beatIndex + 1]
        const answer = question && isQuestionOpen ? [question.why, 'Right!', 'Not this time.'] : []
        const after = phase === 'watch' && next ? [next.question ? `${next.say} ${next.question.ask}` : next.say] : []
        voice.prepare('coach', [...answer, ...after])
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [place, canSpeak, isReady])

    // An answer was given: how it went, and why.
    const answerRef = useRef({ beatIndex, picked })
    useEffect(() => {
        const last = answerRef.current
        answerRef.current = { beatIndex, picked }
        if (!canSpeak || !question || phase !== 'watch') return
        if (last.beatIndex !== beatIndex || last.picked !== undefined || picked === undefined) return
        const isRight = picked === question.answer
        const verdict = isRight ? 'Right!' : picked === null ? 'Here is the answer.' : 'Not this time.'
        const shown = question.inWords ? question.answer.replace(/[.!?]+$/, '') : `\`${question.answer}\``
        const answer = isRight ? '' : `The answer is ${shown}.`
        void voice.say(`${verdict} ${answer} ${question.why}`, 'coach')
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [beatIndex, picked])

    // "Your turn": the goal is reached.
    const hasReached = phase === 'try' && tryState.status === 'reached'
    useEffect(() => {
        if (hasReached && canSpeak) void voice.say('You did it! Press play to watch your own program run.', 'coach')
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [hasReached])

    return {
        isTalking: speaker === 'coach',
        replay: () => void voice.say(live.current.line, 'coach'),
    }
}
