import React, { useEffect, useLayoutEffect, useRef } from 'react'
import { Link } from 'react-router'
import gsap from 'gsap'
import { ArrowLeftIcon, ArrowRightIcon, CircleCheckIcon, GripVerticalIcon, LightbulbIcon, PlayIcon, XIcon, ZapIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import { isMotionReduced } from '@/components/stage/motion'
import { BLUE, BUTTON, GREEN } from '@/components/learn/buttons'
import RichText from '@/components/learn/RichText'
import { throwConfetti } from '@/components/learn/confetti'
import { PuzzleRun } from '@/containers/learn/usePuzzleRun'
import { XP } from '@/lessons/progress'

type PuzzlePanelProps = {
    run: PuzzleRun
    // the number of the unit the puzzle closes
    unitNumber: number
    // 'side': beside the canvas, on a wide screen. A narrow screen shows one thing at a time:
    // 'build' is the whole screen for the lines, 'watch' is a low card under the canvas.
    view: 'side' | 'build' | 'watch'
    // runs the program the lines make now
    onCheck: () => void
    // 'watch': back to the lines
    onBuild?: () => void
}

const LINK = 'inline-flex items-center gap-1.5 rounded-sm text-xs text-slate-500 underline underline-offset-2 outline-none hover:text-slate-800 focus-visible:ring-2 focus-visible:ring-blue-300'

// Why a program stopped, in the words of the lessons. Lines in a wrong order mostly read a box
// too early: those two errors get a sentence of their own.
const explainStop = (message: string) => {
    const early = /Cannot access '(\w+)' before initialization/.exec(message)
    if (early) return `Your program stopped: a line reads \`${early[1]}\` before the line that makes \`${early[1]}\` has run. Watch it run to see where.`
    const missing = /ReferenceError: (\w+) is not defined/.exec(message)
    if (missing) return `Your program stopped: a line reads \`${missing[1]}\`, but there is no box with that name at that moment. Watch it run to see where.`
    return message.replace('Play it to see where.', 'Watch it run to see where.')
}

// A puzzle beside the canvas: the lines of a small program, mixed up. The learner picks a line
// up and taps where it goes, then runs the program. The engine says whether it does the job.
const PuzzlePanel: React.FC<PuzzlePanelProps> = ({ run, unitNumber, view, onCheck, onBuild }) => {
    const { puzzle, order, picked, status, tryState, isSolved } = run
    const rowRefs = useRef(new Map<number, HTMLButtonElement>())
    const topsRef = useRef(new Map<number, number>())
    const solvedRef = useRef<HTMLDivElement>(null)

    // A line that got a new place glides there.
    useLayoutEffect(() => {
        const before = topsRef.current
        const now = new Map<number, number>()
        rowRefs.current.forEach((row, line) => {
            now.set(line, row.offsetTop)
            const from = before.get(line)
            if (from === undefined || from === row.offsetTop || isMotionReduced()) return
            gsap.fromTo(row, { y: from - row.offsetTop }, { y: 0, duration: 0.3, ease: 'power2.out', overwrite: true })
        })
        topsRef.current = now
    }, [order])

    useEffect(() => {
        if (isSolved) throwConfetti(solvedRef.current)
    }, [isSolved])

    const isWrong = status === 'broken' || status === 'not-yet'

    const lines = (
        <ol
            aria-label='The lines of the program, in your order'
            className={cn(
                'space-y-1 rounded-xl border-2 bg-slate-900 p-1.5',
                isSolved ? 'border-emerald-500' : isWrong ? 'border-rose-400' : 'border-slate-700',
            )}
        >
            {order.map((line, place) => {
                const isPicked = picked === place
                const text = puzzle.lines[line]
                return (
                    <li key={line}>
                        <button
                            ref={row => {
                                if (row) rowRefs.current.set(line, row)
                                else rowRefs.current.delete(line)
                            }}
                            type='button'
                            disabled={isSolved}
                            aria-pressed={isPicked}
                            aria-label={picked === null || isPicked
                                ? `Line ${place + 1}: ${text.trim()}. ${isPicked ? 'Picked up. Tap to put it back.' : 'Pick it up.'}`
                                : `Put the picked line here, at place ${place + 1}: now ${text.trim()}`}
                            onClick={() => run.tap(place)}
                            className={cn(
                                'relative flex h-10 w-full touch-manipulation items-center gap-2 rounded-lg px-2 text-left font-code text-[13px] outline-none transition-colors [font-variant-ligatures:none] focus-visible:ring-2 focus-visible:ring-white',
                                isPicked && 'z-10 bg-amber-300 font-semibold text-slate-950 shadow-lg',
                                !isPicked && picked !== null && 'bg-slate-800 text-slate-50 shadow-[inset_0_0_0_1.5px_var(--color-amber-300)] hover:bg-slate-700',
                                !isPicked && picked === null && 'bg-slate-800 text-slate-50 hover:bg-slate-700',
                                isSolved && 'bg-transparent hover:bg-transparent',
                            )}
                        >
                            <span aria-hidden='true' className={cn('w-4 shrink-0 text-right text-xs', isPicked ? 'text-slate-700' : 'text-slate-500')}>{place + 1}</span>
                            <span className='min-w-0 flex-1 overflow-hidden whitespace-pre'>{text}</span>
                            {!isSolved && <GripVerticalIcon aria-hidden='true' className={cn('size-4 shrink-0', isPicked ? 'text-slate-700' : 'text-slate-500')} />}
                        </button>
                    </li>
                )
            })}
        </ol>
    )

    const verdict = (
        <div role='status' className='text-sm leading-relaxed'>
            {status === 'building' && (
                <span className='text-slate-500'>
                    {picked === null ? 'Tap a line to pick it up. Then tap the place where it goes.' : 'Now tap the place where this line goes.'}
                </span>
            )}
            {status === 'checking' && <span className='flex items-center gap-2 text-slate-500'><Spinner />Running your program…</span>}
            {status === 'broken' && tryState.status === 'broken' && (
                <span className='text-rose-700'>
                    {run.isUnreadable
                        ? <RichText text={'The computer can\'t read the program in this order. Every `{` needs its `}` further down, with the lines that belong to it in between.'} />
                        : <RichText text={explainStop(tryState.message)} />}
                </span>
            )}
            {status === 'not-yet' && tryState.status === 'not-yet' && (
                <span className='text-slate-700'>
                    <RichText text={tryState.value === undefined
                        ? `Not there yet. There is no \`${tryState.goal.variable}\` with a value at the end. Watch your program run to see why.`
                        : `Not there yet. Right now \`${tryState.goal.variable}\` ends as \`${tryState.value}\`, not \`${tryState.goal.equals}\`. Watch your program run to see why.`}
                    />
                </span>
            )}
        </div>
    )

    const solved = isSolved && (
        <div ref={solvedRef} className='rounded-2xl bg-emerald-100 px-4 py-3 text-emerald-950'>
            <div className='flex flex-wrap items-center gap-x-2 gap-y-1'>
                <CircleCheckIcon aria-hidden='true' className='size-5 shrink-0 text-emerald-600' />
                <strong className='text-base font-bold'>Solved!</strong>
                {!run.wasSolved && (
                    <span className='ml-auto inline-flex items-center gap-1 rounded-full bg-white/70 px-2 py-0.5 text-xs font-bold text-emerald-800'>
                        <ZapIcon aria-hidden='true' className='size-3.5 fill-amber-400 text-amber-500' />
                        +{XP.puzzle} XP
                    </span>
                )}
            </div>
            <p className='mt-1 text-sm leading-relaxed'><RichText text={puzzle.learned} /></p>
        </div>
    )

    const button = isSolved ? (
        <Button asChild className={cn(BUTTON, GREEN)}>
            <Link to='/learn'>Back to the path<ArrowRightIcon aria-hidden='true' /></Link>
        </Button>
    ) : (
        <Button onClick={onCheck} disabled={status === 'checking'} className={cn(BUTTON, BLUE)}>
            <PlayIcon aria-hidden='true' fill='currentColor' />
            {isWrong ? 'Run it again' : 'Run my program'}
        </Button>
    )

    const helpLinks = !isSolved && (
        <div className='flex flex-wrap gap-x-4 gap-y-1'>
            {!run.isHintShown
                ? <button type='button' onClick={run.showHint} className={LINK}><LightbulbIcon aria-hidden='true' className='size-3.5' />Give me a hint</button>
                : <button type='button' onClick={run.solve} className={LINK}>Show me an order that works</button>}
        </div>
    )

    const hint = run.isHintShown && !isSolved && (
        <p className='rounded-xl bg-amber-50 px-3 py-2 text-sm leading-relaxed text-slate-800'><RichText text={puzzle.hint} /></p>
    )

    const label = `Unit ${unitNumber} puzzle`

    if (view !== 'side') {
        const isWatching = view === 'watch'
        return (
            <section aria-label={`${label}: ${puzzle.title}`} className={cn('flex flex-col bg-white', isWatching ? 'max-h-[56dvh] shrink-0 border-t border-slate-200' : 'h-full')}>
                <div className='flex items-center gap-1 pl-1 pr-3 pt-1'>
                    <Link to='/learn' aria-label='Leave the puzzle: all lessons' className='flex size-9 shrink-0 items-center justify-center rounded-full text-slate-500 outline-none hover:bg-slate-100 hover:text-slate-800 focus-visible:ring-2 focus-visible:ring-blue-300'>
                        <XIcon aria-hidden='true' className='size-5' />
                    </Link>
                    <p className='min-w-0 truncate text-xs font-semibold uppercase tracking-wide text-amber-700'>{label}: <span className='text-slate-700'>{puzzle.title}</span></p>
                </div>
                {isWatching ? (
                    // The canvas plays the program: the card only says how it went.
                    <>
                        <div className='min-h-0 flex-1 overflow-y-auto px-3 pb-2 pt-1'>{solved || verdict}</div>
                        <div className='px-3 pb-2'>
                            {isSolved ? button : (
                                <Button onClick={onBuild} disabled={status === 'checking'} className={cn(BUTTON, BLUE)}>
                                    <ArrowLeftIcon aria-hidden='true' />
                                    Change the order
                                </Button>
                            )}
                        </div>
                    </>
                ) : (
                    <>
                        <div className='min-h-0 flex-1 space-y-2 overflow-y-auto px-3 pb-2 pt-1'>
                            <p className='text-sm font-medium leading-snug text-slate-900'><RichText text={puzzle.task} /></p>
                            {status !== 'building' && (solved || verdict)}
                            {lines}
                            {status === 'building' && verdict}
                            {hint}
                            {helpLinks}
                        </div>
                        <div className='px-3 pb-2'>{button}</div>
                    </>
                )}
            </section>
        )
    }

    return (
        <section aria-label={`${label}: ${puzzle.title}`} className='flex h-full flex-col border-r border-slate-200 bg-white'>
            <header className='border-b border-slate-200 px-5 pb-3 pt-4'>
                <p className='text-xs font-semibold uppercase tracking-wide text-amber-700'>{label}</p>
                <h1 className='mt-1 text-xl font-bold tracking-tight text-slate-950'>{puzzle.title}</h1>
            </header>
            <div className='min-h-0 flex-1 space-y-3 overflow-y-auto px-5 py-5'>
                <p className='text-[15px] font-medium leading-relaxed text-slate-900'><RichText text={puzzle.task} /></p>
                {lines}
                {verdict}
                {hint}
                {helpLinks}
            </div>
            <footer className='space-y-3 border-t border-slate-200 px-5 py-4'>
                {solved}
                {button}
            </footer>
        </section>
    )
}

export default PuzzlePanel
