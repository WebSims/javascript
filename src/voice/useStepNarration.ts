import { useEffect, useInsertionEffect, useRef } from 'react'
import { useSimulatorStore } from '@/hooks/useSimulatorStore'
import { useVoice } from '@/voice/useVoice'
import { voice } from '@/voice/voice'

// A step the viewer stays on for less than this, in milliseconds, is not read out: they are
// on their way somewhere else.
const SETTLE = 220
// how many of the next sentences are made ahead
const AHEAD = 3

type NarrationOptions = {
    // Steps that are not read out: there, somebody else speaks (the coach of a lesson).
    quietSteps?: number[]
}

// Reads the sentence of every step out loud, when the voice is on. While the player plays, it
// waits for the sentence to end before it moves on, like a teacher who finishes a sentence
// before the next slide.
export const useStepNarration = ({ quietSteps }: NarrationOptions = {}) => {
    const { stepViews, currentStep, isPlaying, holdPlayer } = useSimulatorStore()
    const { isReady } = useVoice()
    const index = currentStep?.index ?? 0

    const live = useRef({ isPlaying, quietSteps })
    useInsertionEffect(() => {
        live.current = { isPlaying, quietSteps }
    })
    const lastRef = useRef({ stepViews, index })

    useEffect(() => {
        const last = lastRef.current
        lastRef.current = { stepViews, index }
        if (!isReady) return

        const upcoming = () => {
            const sentences: string[] = []
            for (let step = index + 1; step < stepViews.length && sentences.length < AHEAD; step++) {
                if (live.current.quietSteps?.includes(step)) break
                const sentence = stepViews.at(step)?.sentence
                if (sentence) sentences.push(sentence)
            }
            return sentences
        }

        // Another program, or the same step: nobody moved. The next sentences are made, so the
        // voice is ready when the viewer presses play.
        if (last.stepViews !== stepViews || last.index === index) {
            voice.prepare('steps', upcoming())
            return
        }

        if (live.current.quietSteps?.includes(index)) {
            voice.prepare('steps', upcoming())
            return
        }
        const sentence = stepViews.at(index)?.sentence
        if (!sentence) return

        let isOver = false
        const speak = () => {
            if (live.current.isPlaying) holdPlayer(true)
            voice.say(sentence, 'steps').then(() => {
                if (!isOver) holdPlayer(false)
            })
            voice.prepare('steps', upcoming())
        }
        // The player keeps its own pace. A viewer who steps or drags is given a moment.
        const timer = live.current.isPlaying ? undefined : setTimeout(speak, SETTLE)
        if (live.current.isPlaying) speak()

        return () => {
            isOver = true
            clearTimeout(timer)
            holdPlayer(false)
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [index, stepViews, isReady])

    // Leaving the page: the voice stops with it.
    useEffect(() => () => voice.hush(), [])
}
