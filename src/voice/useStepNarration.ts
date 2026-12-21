import { useEffect, useInsertionEffect, useMemo, useRef } from 'react'
import { useSimulatorStore } from '@/hooks/useSimulatorStore'
import { isRecorded } from '@/voice/recorded'
import { toSpoken } from '@/voice/speakable'
import { useVoice } from '@/voice/useVoice'
import { voice } from '@/voice/voice'

// A step the viewer stays on for less than this, in milliseconds, is not read out: they are
// on their way somewhere else.
const SETTLE = 220
// how many of the next sentences are made ahead
const AHEAD = 3
// a run with more steps than this is not one that was recorded
const LONGEST_RECORDED = 600

type NarrationOptions = {
    // Steps that are not read out: there, somebody else speaks (the coach of a lesson).
    quietSteps?: number[]
    // The page has recorded sentences only, like a puzzle: see `canRead`.
    isRecordedOnly?: boolean
}

// Reads the sentence of every step out loud, when the voice is on. While the player plays, it
// waits for the sentence to end before it moves on, like a teacher who finishes a sentence
// before the next slide.
export const useStepNarration = ({ quietSteps, isRecordedOnly = false }: NarrationOptions = {}) => {
    const { stepViews, currentStep, isPlaying, holdPlayer } = useSimulatorStore()
    const { isOn, status } = useVoice()
    const index = currentStep?.index ?? 0

    // Where only recorded sentences can be heard, a run is read out when every step of it is
    // recorded, and not at all when one is missing: half a story is worse than none. With the
    // model on the device, every sentence can be made.
    const canRead = useMemo(() => {
        if (!isRecordedOnly || status === 'ready') return true
        if (!isOn || stepViews.length > LONGEST_RECORDED) return false
        for (let step = 0; step < stepViews.length; step++) {
            const sentence = stepViews.at(step)?.sentence
            if (sentence && !toSpoken(sentence).every(isRecorded)) return false
        }
        return true
    }, [isRecordedOnly, status, isOn, stepViews])

    const live = useRef({ isPlaying, quietSteps })
    useInsertionEffect(() => {
        live.current = { isPlaying, quietSteps }
    })
    const lastRef = useRef({ stepViews, index })

    // What comes next is made while this step is heard. It stops where somebody else speaks.
    const getUpcoming = () => {
        const sentences: string[] = []
        for (let step = index + 1; step < stepViews.length && sentences.length < AHEAD; step++) {
            if (quietSteps?.includes(step)) break
            const sentence = stepViews.at(step)?.sentence
            if (sentence) sentences.push(sentence)
        }
        return sentences
    }

    useEffect(() => {
        const last = lastRef.current
        lastRef.current = { stepViews, index }
        if (!isOn || !canRead) return

        // Another program, or the same step: nobody moved. The next sentences are made, so the
        // voice is ready when the viewer presses play.
        if (last.stepViews !== stepViews || last.index === index) {
            voice.prepare('steps', getUpcoming())
            return
        }

        if (live.current.quietSteps?.includes(index)) {
            voice.prepare('steps', getUpcoming())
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
            voice.prepare('steps', getUpcoming())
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
    }, [index, stepViews, isOn, canRead])

    // The model has come: the sentences it has to make are made ahead from here on.
    useEffect(() => {
        if (isOn && status === 'ready') voice.prepare('steps', getUpcoming())
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [status])

    // Leaving the page: the voice stops with it.
    useEffect(() => () => voice.hush(), [])
}
