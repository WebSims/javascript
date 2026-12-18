import { useEffect, useInsertionEffect, useRef } from 'react'
import { useSimulatorStore } from '@/hooks/useSimulatorStore'
import { getVerdict } from '@/components/learn/verdict'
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
// its question when the run gets there, and after a check how it went, the right answer when
// it was missed, and why. Between the parts, the voice reads the steps.
export const useCoachVoice = (run: LessonRun, said: string): CoachVoice => {
    const { currentStep } = useSimulatorStore()
    const { isReady: canSpeak, speaker } = useVoice()
    const { lesson, phase, beat, beatIndex, beatSteps, isReady, isQuestionOpen, isPracticing, answers, asked, combo, tryState } = run
    const { question } = beat
    const answer = answers[beatIndex]
    const index = currentStep?.index ?? 0

    // The coach speaks where a part starts. On the steps after it, the steps are read out.
    const isAtStart = phase === 'try' || index === beatSteps[beatIndex]
    const line = phase === 'try' ? `${said} ${lesson.challenge.task}`
        : question && isQuestionOpen ? `${said} ${question.ask}`
        : said
    // A question that is asked again in practice is said again.
    const place = `${phase}:${beatIndex}:${isAtStart}:${isPracticing}`

    const live = useRef({ line })
    useInsertionEffect(() => {
        live.current = { line }
    })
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
        const verdict = question && isQuestionOpen ? [question.why, 'Right!', 'Not quite.'] : []
        const after = phase === 'watch' && !isPracticing && next ? [next.question ? `${next.say} ${next.question.ask}` : next.say] : []
        voice.prepare('coach', [...verdict, ...after])
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [place, canSpeak, isReady])

    // An answer was checked: how it went, the right answer when it was missed, and why.
    const answerRef = useRef({ beatIndex, answer })
    useEffect(() => {
        const last = answerRef.current
        answerRef.current = { beatIndex, answer }
        if (!canSpeak || !question || phase !== 'watch') return
        if (last.beatIndex !== beatIndex || last.answer || !answer) return
        const isCode = !(question.kind === 'choice' && question.inWords)
        const truth = asked ? (isCode ? `\`${asked.truthText}\`` : asked.truthText.replace(/[.!?]+$/, '')) : ''
        const right = answer.isRight || !truth ? '' : `The right answer is ${truth}.`
        const verdict = getVerdict(answer, combo)
        void voice.say(`${/[.!?]$/.test(verdict) ? verdict : `${verdict}.`} ${right} ${question.why}`, 'coach')
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [beatIndex, answer])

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
