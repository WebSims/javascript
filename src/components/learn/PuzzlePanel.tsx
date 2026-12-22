import React from 'react'
import { Link } from 'react-router'
import { ArrowLeftIcon, GripVerticalIcon, LightbulbIcon, PlayIcon, XIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import { BLUE, BUTTON, GREEN } from '@/components/learn/buttons'
import NextStep from '@/components/learn/NextStep'
import RichText from '@/components/learn/RichText'
import SolvedNote from '@/components/learn/SolvedNote'
import { useLineDrag } from '@/components/learn/useLineDrag'
import { PuzzleRun } from '@/containers/learn/usePuzzleRun'
import { getPuzzleVerdict } from '@/lessons/lines'
import { XP } from '@/lessons/progress'
import VoiceButton from '@/voice/VoiceButton'
import { getPathPlace } from '@/lessons/path'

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
    // says what the puzzle said last once more
    onReplay: () => void
}

const LINK = 'inline-flex items-center gap-1.5 rounded-sm text-xs text-slate-500 underline underline-offset-2 outline-none hover:text-slate-800 focus-visible:ring-2 focus-visible:ring-blue-300'

// A puzzle beside the canvas: the lines of a small program, mixed up. The learner drags a line
// to its place (or picks it up and taps where it goes), then runs the program. The engine says
// whether it does the job.
const PuzzlePanel: React.FC<PuzzlePanelProps> = ({ run, unitNumber, view, onCheck, onBuild, onReplay }) => {
    const { puzzle, order, picked, status, tryState, isSolved } = run
    const drag = useLineDrag({ order, isLocked: isSolved, onStart: run.putDown, onMove: run.move })

    // The arrow keys carry the picked line up or down, one place at a time.
    const handleKeyDown = (event: React.KeyboardEvent, place: number) => {
        if (picked !== place || (event.key !== 'ArrowUp' && event.key !== 'ArrowDown')) return
        event.preventDefault()
        const to = place + (event.key === 'ArrowUp' ? -1 : 1)
        if (to >= 0 && to < order.length) run.move(place, to, true)
    }

    const isWrong = status === 'broken' || status === 'not-yet'

    const lines = (
        <ol
            ref={drag.listRef}
            aria-label='The lines of the program, in your order'
            className={cn(
                'relative space-y-1 rounded-xl border-2 bg-slate-900 p-1.5',
                isSolved ? 'border-emerald-500' : isWrong ? 'border-rose-400' : 'border-slate-700',
            )}
        >
            {order.map((line, place) => {
                const isDragged = drag.dragged === line
                const isPicked = picked === place || isDragged
                const text = puzzle.lines[line]
                return (
                    <li key={line}>
                        <button
                            ref={row => drag.setRow(line, row)}
                            {...drag.getRowProps(line)}
                            type='button'
                            disabled={isSolved}
                            aria-pressed={isPicked}
                            aria-label={picked === null || isPicked
                                ? `Line ${place + 1}: ${text.trim()}. ${isPicked ? 'Picked up. The arrow keys move it. Tap to put it back.' : 'Pick it up.'}`
                                : `Put the picked line here, at place ${place + 1}: now ${text.trim()}`}
                            onClick={() => {
                                if (!drag.isDragClick()) run.tap(place)
                            }}
                            onKeyDown={event => handleKeyDown(event, place)}
                            className={cn(
                                'relative flex min-h-10 w-full touch-manipulation select-none items-center gap-2 rounded-lg px-2 py-1.5 text-left font-code text-[13px] leading-5 outline-none transition-colors [font-variant-ligatures:none] focus-visible:ring-2 focus-visible:ring-white',
                                isPicked && 'z-10 bg-amber-300 font-semibold text-slate-950 shadow-lg',
                                isDragged ? 'z-20 cursor-grabbing shadow-xl' : !isSolved && 'cursor-grab',
                                !isPicked && picked !== null && 'bg-slate-800 text-slate-50 shadow-[inset_0_0_0_1.5px_var(--color-amber-300)] hover:bg-slate-700',
                                !isPicked && picked === null && 'bg-slate-800 text-slate-50 hover:bg-slate-700',
                                isSolved && 'bg-transparent hover:bg-transparent',
                            )}
                        >
                            <span aria-hidden='true' className={cn('w-4 shrink-0 text-right text-xs', isPicked ? 'text-slate-700' : 'text-slate-500')}>{place + 1}</span>
                            {/* A line that is wider than the card goes on below: no part of it may be cut off. */}
                            <span className='min-w-0 flex-1 whitespace-pre-wrap wrap-anywhere'>{text}</span>
                            {/* The grip: a finger drags the line here. The rest of the row scrolls the page. */}
                            {!isSolved && (
                                <span data-grip aria-hidden='true' className='-my-1.5 -mr-2 flex w-10 shrink-0 touch-none items-center justify-center self-stretch'>
                                    <GripVerticalIcon className={cn('size-4', isPicked ? 'text-slate-700' : 'text-slate-500')} />
                                </span>
                            )}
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
                    {picked === null ? 'Drag a line to its place. Or tap it, then tap the place where it goes.' : 'Now tap the place where this line goes.'}
                </span>
            )}
            {status === 'checking' && <span className='flex items-center gap-2 text-slate-500'><Spinner />Running your program…</span>}
            {isWrong && <span className={status === 'broken' ? 'text-rose-700' : 'text-slate-700'}><RichText text={getPuzzleVerdict(tryState, run.isUnreadable)} /></span>}
        </div>
    )

    const solved = isSolved && <SolvedNote xp={run.wasSolved ? 0 : XP.puzzle} learned={puzzle.learned} />

    const button = isSolved ? (
        <NextStep after={puzzle.id} className={cn(BUTTON, GREEN)} />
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
                    <Link to={getPathPlace(puzzle.id)} aria-label='Leave the puzzle: all lessons' className='flex size-9 shrink-0 items-center justify-center rounded-full text-slate-500 outline-none hover:bg-slate-100 hover:text-slate-800 focus-visible:ring-2 focus-visible:ring-blue-300'>
                        <XIcon aria-hidden='true' className='size-5' />
                    </Link>
                    <p className='min-w-0 flex-1 truncate text-xs font-semibold uppercase tracking-wide text-amber-700'>{label}: <span className='text-slate-700'>{puzzle.title}</span></p>
                    {/* Hear the puzzle: the first press turns the voice on, the next ones say the line again. */}
                    <VoiceButton look='bubble' onReplay={onReplay} />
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
            <header className='flex items-start gap-3 border-b border-slate-200 px-5 pb-3 pt-4'>
                <div className='min-w-0 flex-1'>
                    <p className='text-xs font-semibold uppercase tracking-wide text-amber-700'>{label}</p>
                    <h1 className='mt-1 text-xl font-bold tracking-tight text-slate-950'>{puzzle.title}</h1>
                </div>
                <VoiceButton look='bubble' onReplay={onReplay} />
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
