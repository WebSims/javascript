import { useEffect, useMemo, useState } from 'react'
import { useSimulatorStore } from '@/hooks/useSimulatorStore'
import { TryState, getTryState } from '@/lessons/beats'
import { XP, useProgress } from '@/lessons/progress'
import { buildProgram, getStartOrder, moveLine } from '@/lessons/puzzles'
import { Puzzle } from '@/lessons/types'
import { playSound } from '@/components/learn/sounds'

export type PuzzleRun = {
    puzzle: Puzzle
    // the lines as the learner has them now, as places in `puzzle.lines`
    order: number[]
    // the line the learner has picked up, as a place in `order`, or null
    picked: number | null
    // false until the learner has run a program: there is nothing on the canvas before
    hasRun: boolean
    // 'building' when the lines were moved since the last run
    status: TryState['status'] | 'building'
    tryState: TryState
    isSolved: boolean
    // the program that was run last can't be read: a brace is out of place
    isUnreadable: boolean
    // it was solved before this visit
    wasSolved: boolean
    isHintShown: boolean
    showHint: () => void
    // picks a line up, or puts the picked line in at this place
    tap: (place: number) => void
    // puts the picked line back where it is
    putDown: () => void
    // moves a line from one place to another. `isHeld`: the line stays picked up
    move: (from: number, to: number, isHeld?: boolean) => void
    // runs the program the lines make now
    check: () => void
    // puts the lines in an order that works
    solve: () => void
}

const MAIN_FILE = 'src/main.js'

// A puzzle on top of the simulator: keeps the order of the lines, runs the program they make
// when the learner asks for it, and lets the engine say whether the goals are reached.
export const usePuzzleRun = (puzzle: Puzzle): PuzzleRun => {
    const { steps, stepsCode, isRunning, astError, simulatorError, initializeFiles, changeStep, togglePlaying } = useSimulatorStore()
    const { progress, earn, earnXp } = useProgress()
    const [order, setOrder] = useState(() => getStartOrder(puzzle))
    const [picked, setPicked] = useState<number | null>(null)
    // the program that was run last
    const [checked, setChecked] = useState<string | null>(null)
    const [wasSolved] = useState(!!progress[puzzle.id]?.done)
    const [isHintShown, setIsHintShown] = useState(false)
    const code = buildProgram(puzzle, order)

    const tryState = useMemo(
        () => getTryState({ draft: checked ?? '', astError, simulatorError, isRunning, steps, stepsCode }, puzzle.goals),
        [checked, astError, simulatorError, isRunning, steps, stepsCode, puzzle],
    )
    const status = checked === code ? tryState.status : 'building'
    const isSolved = status === 'reached'

    // "Run my program" runs it: the new run plays from its first step.
    useEffect(() => {
        if (checked !== null && stepsCode === checked && steps.length > 0) togglePlaying(true)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [steps])

    useEffect(() => {
        if (status === 'not-yet' || status === 'broken') playSound('wrong')
        if (status !== 'reached') return
        playSound('right')
        if (progress[puzzle.id]?.done) return
        earn(puzzle.id, { done: true })
        // a solved puzzle counts for the day, like a finished lesson
        earnXp(XP.puzzle, true)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [status])

    const tap = (place: number) => {
        if (isSolved) return
        if (picked === null) {
            setPicked(place)
            return
        }
        if (picked !== place) setOrder(moveLine(order, picked, place))
        setPicked(null)
    }

    const move = (from: number, to: number, isHeld = false) => {
        if (isSolved) return
        if (from !== to) setOrder(moveLine(order, from, to))
        setPicked(isHeld ? to : null)
    }

    const run = (program: string) => {
        setPicked(null)
        // the same program once more: it has run already, so it only plays again
        if (program === checked && stepsCode === program) {
            changeStep(0)
            togglePlaying(true)
            return
        }
        setChecked(program)
        initializeFiles({ [MAIN_FILE]: program })
    }

    return {
        puzzle,
        order,
        picked,
        hasRun: checked !== null,
        status,
        tryState,
        isSolved,
        isUnreadable: checked !== null && !!astError,
        wasSolved,
        isHintShown,
        showHint: () => setIsHintShown(true),
        tap,
        putDown: () => setPicked(null),
        move,
        check: () => run(code),
        solve: () => {
            setOrder(puzzle.lines.map((_, index) => index))
            setPicked(null)
        },
    }
}
