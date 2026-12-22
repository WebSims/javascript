import { useEffect, useMemo, useState } from 'react'
import { useSimulatorStore } from '@/hooks/useSimulatorStore'
import { shuffle } from '@/lessons/shuffle'
import { XP, useProgress } from '@/lessons/progress'
import { moveOn } from '@/lessons/reads'
import { getReadKey, gradeAnswer } from '@/lessons/review'
import { ReadCard, Reading } from '@/lessons/types'
import { playSound } from '@/components/learn/sounds'

export type ReadRun = {
    reading: Reading
    // the program on show
    card: ReadCard
    // what it could be for, in an order of its own
    choices: string[]
    // 'ask': what is it for? 'told': the answer is checked and the run shows it. 'solved': every program was read right
    phase: 'ask' | 'told' | 'solved'
    // how many programs were shown so far, this one not counted
    turn: number
    // how many programs were read right, and how many there are
    rightCount: number
    // this program was read wrong before, and is back
    isAgain: boolean
    pick: string | undefined
    // whether the answer that was checked is the right one
    isRight: boolean
    isPlaying: boolean
    // the program on show is not at its first step any more
    hasStarted: boolean
    // it was solved before this visit
    wasSolved: boolean
    pickChoice: (choice: string) => void
    check: () => void
    // plays the program from where it is, or from its start when it is at its end, or pauses it
    play: () => void
    // on to the next program, or to the end
    goOn: () => void
}

const MAIN_FILE = 'src/main.js'

// A reading on top of the simulator: shows one small program at a time, asks what it is for,
// and plays it once the learner has answered. A program that was read wrong comes back after
// the others, until every one was read right.
export const useReadRun = (reading: Reading): ReadRun => {
    const { currentStep, totalSteps, isPlaying, initializeFiles, changeStep, togglePlaying } = useSimulatorStore()
    const { progress, earn, earnXp } = useProgress()
    // the programs still to read, by their place in the reading: the first one is on show
    const [queue, setQueue] = useState(() => reading.cards.map((_, index) => index))
    const [turn, setTurn] = useState(0)
    const [missed, setMissed] = useState<number[]>([])
    const [pick, setPick] = useState<string | undefined>(undefined)
    const [checked, setChecked] = useState<string | null>(null)
    const [wasSolved] = useState(!!progress[reading.id]?.done)

    const isSolved = queue.length === 0
    // at the end the program that was read last stays on show
    const [lastIndex, setLastIndex] = useState(0)
    const cardIndex = queue[0] ?? lastIndex
    const card = reading.cards[cardIndex]
    const choices = useMemo(() => shuffle([card.answer, ...card.wrong], card.code.length + turn), [card, turn])
    const phase = isSolved ? 'solved' : checked === null ? 'ask' : 'told'
    const isRight = checked === card.answer

    useEffect(() => {
        initializeFiles({ [MAIN_FILE]: card.code })
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [card])

    useEffect(() => {
        if (!isSolved || progress[reading.id]?.done) return
        earn(reading.id, { done: true })
        // a reading counts for the day, like a finished lesson
        earnXp(XP.read, true)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isSolved])

    const play = () => {
        if (isPlaying) {
            togglePlaying(false)
            return
        }
        if ((currentStep?.index ?? 0) >= totalSteps - 1) changeStep(0)
        togglePlaying(true)
    }

    return {
        reading,
        card,
        choices,
        phase,
        turn,
        rightCount: reading.cards.length - queue.length,
        isAgain: missed.includes(cardIndex),
        pick: checked ?? pick,
        isRight,
        isPlaying,
        hasStarted: isPlaying || (currentStep?.index ?? 0) > 0,
        wasSolved,
        pickChoice: choice => {
            if (phase === 'ask') setPick(choice)
        },
        check: () => {
            if (phase !== 'ask' || pick === undefined) return
            playSound(pick === card.answer ? 'right' : 'wrong')
            setChecked(pick)
            // The program comes back in practice: soon when it was read wrong. Its second
            // showing here does not count, because the answer was just told.
            if (!missed.includes(cardIndex)) gradeAnswer(getReadKey(reading.id, cardIndex), pick === card.answer)
            // the run is the proof: it plays from the first step
            changeStep(0)
            togglePlaying(true)
        },
        play,
        goOn: () => {
            if (phase !== 'told') return
            const left = moveOn(queue, isRight)
            setLastIndex(cardIndex)
            setQueue(left)
            if (left.length === 0) return
            togglePlaying(false)
            if (!isRight && !missed.includes(cardIndex)) setMissed([...missed, cardIndex])
            setTurn(turn + 1)
            setPick(undefined)
            setChecked(null)
        },
    }
}
