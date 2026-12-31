import React, { useRef } from 'react'
import { Check, Repeat, X, Zap } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Layer } from '@/core/stepViews'
import { CODE, Metrics, Piece, Range, getCodeHeight, countLines, getRestLine, pageLines, toLines, toPieces } from '@/components/stage/geometry'
import { EASING, TIMING, getCodeLanding, useFilmParts, useStageMotion } from '@/components/stage/motion'
import CodeRow from '@/components/stage/CodeRow'
import Sigil from '@/components/stage/Sigil'
import ValueTile from '@/components/stage/ValueTile'
import CodeText from '@/components/code/CodeText'

type CodeSheetProps = {
    layer: Layer
    // The same layer one step earlier, while the change from that step is on the screen.
    previous: Layer | null
    code: string
    metrics: Metrics
    // Parts of the code that a value flies to or from in this step.
    marks: Range[]
    // The mark of the function that the part in focus calls, at the step that presses its play
    // button, and of the one that was called in the step before.
    calling: string | null
    called: string | null
}

const keyOf = (range: Range) => `${range[0]}:${range[1]}`

// The word "round" on a loop's line needs this many characters of free room after the code.
// The widest line of the code has 3 of them (see getMetrics).
const ROUND_ROOM = 6

// How much of code that is passed over still shows.
const SKIPPED_OPACITY = 0.32

// The code the computer passes over now, and the code that finished ifs and loops did not run.
const getSkipped = (layer: Layer) => [...(layer.skipped ?? []), ...(layer.passed ?? [])]

const isSkipped = (layer: Layer, range: Range) => getSkipped(layer).some(skipped => range[0] >= skipped[0] && range[1] <= skipped[1])

// Where the band behind the lines in focus stands.
const getBand = (code: string, layer: Layer, marks: Range[], metrics: Metrics) => {
    const { lines } = pageLines(toLines(code, toPieces(code, layer.codeRange, layer.subs, layer.focus, marks)), getRestLine(code, layer))
    const focusLines = lines.flatMap((line, index) => line.pieces.some(piece => piece.inFocus) ? [index] : [])
    // from the first line with code in focus to the last one, empty lines in between included
    const count = focusLines.length > 0 ? focusLines[focusLines.length - 1] - focusLines[0] + 1 : 0
    return {
        top: CODE.padY + (focusLines[0] ?? 0) * metrics.line + 2,
        height: Math.max(count, 1) * metrics.line - 4,
        opacity: count > 0 && count <= 2 ? 1 : 0,
    }
}

// Which round a loop is in, on the line the loop starts on. It pops when the next round starts.
// `isOver` once the loop has ended: the badge turns gray and says how many rounds it ran.
// `isShort` when the line leaves no room for the word.
const RoundBadge: React.FC<{ round: number, before: number | undefined, isOver: boolean, isShort: boolean }> = ({ round, before, isOver, isShort }) => {
    const badgeRef = useRef<HTMLSpanElement>(null)
    useFilmParts(film => {
        if (before === round || isOver) return
        film.add(badgeRef.current, [{ transform: 'scale(1.5)' }, { transform: 'scale(1)' }], { duration: TIMING.pop, easing: EASING.pop })
    })
    const words = isOver ? `${round} ${round === 1 ? 'round' : 'rounds'}` : `round ${round}`
    return (
        <span
            ref={badgeRef}
            {...(isOver ? { 'data-rounds': round } : { 'data-round': round })}
            aria-label={isOver ? `this loop ran ${words}` : `round ${round} of this loop`}
            className={cn(
                'flex shrink-0 items-center gap-[0.3em] rounded-full px-[0.6em] py-[0.15em] font-sans text-[0.62em] font-semibold leading-none ring-1',
                isOver ? 'bg-slate-100 text-slate-500 ring-slate-300' : 'bg-sky-100 text-sky-800 ring-sky-300',
                // With room it follows the code. Without, it keeps to the right edge, where a
                // value that makes the line longer cannot push it out of sight.
                isShort ? 'absolute right-1.5 top-[calc(50%-0.75em)] origin-right' : 'ml-[1.2em] origin-left self-center',
            )}
        >
            <Repeat aria-hidden='true' className='size-[1em]' />
            {isShort ? (isOver ? `${round}×` : round) : words}
        </span>
    )
}

// What the test of an if came to, on the line of the test: it stays while the code the if
// picked runs, so the reason the code is where it is stays in sight. It pops in as the value
// of the test turns back into code. `isShort` when the line leaves no room for the word.
// `isPast` once the if is over: the mark stays, in a quiet look.
const AnswerMark: React.FC<{ isYes: boolean, isNew: boolean, isPast: boolean, isShort: boolean }> = ({ isYes, isNew, isPast, isShort }) => {
    const markRef = useRef<HTMLSpanElement>(null)
    useFilmParts(film => {
        if (isNew) film.add(markRef.current, [{ transform: 'scale(0.4)', opacity: 0 }, { transform: 'scale(1)', opacity: 1 }], { duration: TIMING.pop, easing: EASING.pop })
    })
    const Icon = isYes ? Check : X
    return (
        <span
            ref={markRef}
            data-answer={isYes}
            {...(isPast ? { 'data-past': '' } : {})}
            aria-label={`this test was ${isYes}`}
            className={cn(
                'flex shrink-0 items-center gap-[0.25em] rounded-full px-[0.6em] py-[0.15em] font-sans text-[0.62em] font-semibold leading-none ring-1 transition-colors',
                isPast
                    ? cn('bg-white ring-slate-200', isYes ? 'text-emerald-600' : 'text-slate-400')
                    : isYes ? 'bg-emerald-100 text-emerald-800 ring-emerald-300' : 'bg-slate-100 text-slate-500 ring-slate-300',
                isShort ? 'absolute right-1.5 top-[calc(50%-0.75em)] origin-right' : 'ml-[1.2em] origin-left self-center',
            )}
        >
            <Icon aria-hidden='true' strokeWidth={3} className='size-[1em]' />
            {!isShort && String(isYes)}
        </span>
    )
}

// The line an error stopped: the mark stays while the error looks for its catch and while the
// catch runs, so the jump has a start in sight. `isPast` once that try is over.
const ErrorMark: React.FC<{ isNew: boolean, isPast: boolean, isShort: boolean }> = ({ isNew, isPast, isShort }) => {
    const markRef = useRef<HTMLSpanElement>(null)
    useFilmParts(film => {
        if (isNew) film.add(markRef.current, [{ transform: 'scale(0.4)', opacity: 0 }, { transform: 'scale(1)', opacity: 1 }], { duration: TIMING.pop, easing: EASING.pop })
    })
    return (
        <span
            ref={markRef}
            data-error=''
            {...(isPast ? { 'data-past': '' } : {})}
            aria-label='an error stopped this line'
            className={cn(
                'flex shrink-0 items-center gap-[0.25em] rounded-full px-[0.6em] py-[0.15em] font-sans text-[0.62em] font-semibold leading-none ring-1 transition-colors',
                isPast ? 'bg-white text-rose-400 ring-rose-200' : 'bg-rose-100 text-rose-700 ring-rose-300',
                isShort ? 'absolute right-1.5 top-[calc(50%-0.75em)] origin-right' : 'ml-[1.2em] origin-left self-center',
            )}
        >
            <Zap aria-hidden='true' strokeWidth={3} className='size-[1em]' />
            {!isShort && 'error'}
        </span>
    )
}

// The spirit of the function a call is about to run, on the mark, right before the call: a name
// that holds a function is read like any other name, so the spirit comes here from memory (see
// Scene.tsx). The code makes room for it just before it lands. `isLeaving` one step later: the
// button has been pressed, and the code closes again.
const CallSpirit: React.FC<{ mark: string, isLeaving: boolean }> = ({ mark, isLeaving }) => {
    const roomRef = useRef<HTMLSpanElement>(null)
    useFilmParts(film => {
        const room = roomRef.current
        if (!room) return
        const open = `${room.scrollWidth}px`
        if (isLeaving) film.add(room, [{ width: open, opacity: 1 }, { width: '0px', opacity: 0 }], { duration: TIMING.morph, easing: EASING.move })
        else film.add(room, [{ width: '0px' }, { width: open }], { at: TIMING.flight - TIMING.morph, duration: TIMING.morph, easing: EASING.move })
    })
    return (
        <span ref={roomRef} data-call-spirit={isLeaving ? 'leaving' : 'here'} className={cn('flex h-0 items-center', isLeaving ? 'w-0 opacity-0' : 'w-[2.2em]')}>
            <span className='flex w-[2.2em] shrink-0'><Sigil mark={mark} isSpirit /></span>
        </span>
    )
}

// The mark on the part in focus. A call that gives its answer back marks nothing. A call that
// has paused marks the yield it will go on from.
const getMark = (layer: Layer) => {
    if (layer.status === 'returning') return null
    if (layer.status === 'paused') return 'bg-indigo-200 text-indigo-950'
    return layer.status === 'waiting' ? 'bg-amber-300 text-amber-950' : 'bg-yellow-400'
}

// The code of one layer. Parts that have a value are replaced by that value, in place,
// so the line reads like an equation being solved.
const CodeSheet: React.FC<CodeSheetProps> = ({ layer, previous, code, metrics, marks, calling, called }) => {
    const bandRef = useRef<HTMLDivElement>(null)
    const linesRef = useRef<HTMLDivElement>(null)
    const motion = useStageMotion()
    // The code that is passed over is made of pieces of its own, so it can fade.
    const pieces = toPieces(code, layer.codeRange, layer.subs, layer.focus, [...marks, ...getSkipped(layer)])
    const { lines, hasLinesAbove, hasLinesBelow } = pageLines(toLines(code, pieces), getRestLine(code, layer))
    // the loops that run, by the number of the line each one starts on
    const lineOf = (position: number) => code.slice(0, position).split('\n').length
    // the loops that are over too: each shows how many rounds it ran
    const rounds = new Map<number, { at: number, round: number, isOver: boolean }>([
        ...(layer.endedLoops ?? []).map(loop => [lineOf(loop.at), { at: loop.at, round: loop.rounds, isOver: true }] as const),
        ...(layer.loops ?? []).map(loop => [lineOf(loop.at), { ...loop, isOver: false }] as const),
    ])
    const roundsBefore = new Map((previous?.loops ?? []).map(loop => [loop.at, loop.round]))
    // what the test of each if came to, by the number of the line the test ends on
    const answers = new Map((layer.answers ?? []).map(answer => [lineOf(answer.at), answer]))
    const answersBefore = new Set((previous?.answers ?? []).map(answer => answer.at))
    // the lines an error stopped
    const errors = new Map((layer.errors ?? []).map(error => [lineOf(error.at), error]))
    const errorsBefore = new Set((previous?.errors ?? []).map(error => error.at))
    const allLines = code.split('\n')
    const longest = Math.max(...allLines.map(line => line.length))
    const isReturning = layer.status === 'returning'
    const isWaiting = layer.status === 'waiting'
    const isPaused = layer.status === 'paused'
    const band = getBand(code, layer, marks, metrics)
    const spirit = calling ?? called
    const firstInFocus = lines.find(line => line.pieces.some(piece => piece.inFocus))

    // The band glides from the lines it marked one step ago.
    useFilmParts(film => {
        if (!previous) return
        const before = getBand(code, previous, marks, metrics)
        if (before.top === band.top && before.height === band.height && before.opacity === band.opacity) return
        film.add(
            bandRef.current,
            [
                { top: `${before.top}px`, height: `${before.height}px`, opacity: before.opacity },
                { top: `${band.top}px`, height: `${band.height}px`, opacity: band.opacity },
            ],
            { duration: TIMING.morph, easing: EASING.move },
        )
    })

    // Code that the computer starts to pass over in this step fades. Code it passed over before stays faded.
    useFilmParts(film => {
        if (!previous || !linesRef.current) return
        linesRef.current.querySelectorAll<HTMLElement>('[data-skipped]').forEach(part => {
            const [start, end] = (part.dataset.code ?? '').split(':').map(Number)
            if (isSkipped(previous, [start, end])) return
            film.add(part, [{ opacity: 1 }, { opacity: SKIPPED_OPACITY }], { duration: TIMING.morph, easing: EASING.move })
        })
    })

    // The code a value replaces, as it stood one step ago. null for a value that was already there.
    const getGhost = (piece: Piece) => {
        if (!previous || previous.subs.some(sub => keyOf(sub.range) === keyOf(piece.range))) return null
        const old = toPieces(code, piece.range, previous.subs, previous.focus)
        return (
            <CodeRow pieces={old} mark={getMark(previous)}>
                {item => item.value
                    ? <ValueTile key={keyOf(item.range)} value={item.value} isNow={item.isFresh} />
                    : <span key={keyOf(item.range)}><CodeText code={code} range={item.range} isCollapsed /></span>}
            </CodeRow>
        )
    }

    return (
        <div
            className='relative min-w-0 flex-1 overflow-hidden font-code font-medium text-slate-800'
            style={{ height: getCodeHeight(countLines(code, layer.codeRange), metrics), fontSize: metrics.font, lineHeight: `${metrics.line}px` }}
        >
            <div
                ref={bandRef}
                aria-hidden='true'
                className={cn('absolute left-1.5 right-1.5 rounded-lg transition-colors', isReturning ? 'bg-emerald-200/80' : isPaused ? 'bg-indigo-100' : isWaiting ? 'bg-amber-200/60' : 'bg-yellow-200')}
                style={band}
            />
            {/* More lines above or below: three dots in the column of the line numbers. */}
            {hasLinesAbove && <span aria-hidden='true' className='absolute left-0 top-0 pr-3 text-right text-xs leading-3 text-slate-400' style={{ width: CODE.gutter }}>…</span>}
            {hasLinesBelow && <span aria-hidden='true' className='absolute bottom-0.5 left-0 pr-3 text-right text-xs leading-3 text-slate-400' style={{ width: CODE.gutter }}>…</span>}

            <div ref={linesRef} className='relative' style={{ paddingTop: CODE.padY }}>
                {lines.map(line => (
                    <div key={line.number} className='relative flex' style={{ height: metrics.line }}>
                        <span aria-hidden='true' className='shrink-0 select-none pr-3 text-right font-normal text-slate-400' style={{ width: CODE.gutter, fontSize: metrics.font * 0.8 }}>
                            {line.number}
                        </span>
                        <span className='flex items-center whitespace-pre'>
                            <CodeRow
                                pieces={line.pieces}
                                mark={getMark(layer)}
                                lead={spirit && line === firstInFocus && <CallSpirit key='spirit' mark={spirit} isLeaving={!calling} />}
                            >
                                {piece => {
                                    const key = keyOf(piece.range)
                                    if (!piece.value) {
                                        const skipped = isSkipped(layer, piece.range)
                                        return (
                                            <span
                                                key={key}
                                                data-code={key}
                                                {...(piece.inFocus && !isReturning ? { 'data-focus': '' } : {})}
                                                {...(skipped ? { 'data-skipped': '', style: { opacity: SKIPPED_OPACITY } } : {})}
                                            >
                                                <CodeText code={code} range={piece.range} />
                                            </span>
                                        )
                                    }
                                    const ghost = getGhost(piece)
                                    return (
                                        <ValueTile
                                            key={`value-${key}`}
                                            value={piece.value}
                                            isNow={piece.isFresh}
                                            ghost={ghost}
                                            at={ghost ? getCodeLanding(motion, layer.id, piece.range) : 0}
                                            anchor={{ 'data-code': key, ...(piece.inFocus ? { 'data-focus': '' } : {}) }}
                                        />
                                    )
                                }}
                            </CodeRow>
                        </span>
                        {answers.has(line.number) && (
                            <AnswerMark
                                isYes={answers.get(line.number)?.isYes ?? false}
                                isNew={!!previous && !answersBefore.has(answers.get(line.number)?.at ?? -1)}
                                isPast={!!answers.get(line.number)?.isPast}
                                isShort={(allLines[line.number - 1]?.length ?? 0) > longest - ROUND_ROOM}
                            />
                        )}
                        {errors.has(line.number) && (
                            <ErrorMark
                                isNew={!!previous && !errorsBefore.has(errors.get(line.number)?.at ?? -1)}
                                isPast={!!errors.get(line.number)?.isPast}
                                isShort={(allLines[line.number - 1]?.length ?? 0) > longest - ROUND_ROOM}
                            />
                        )}
                        {rounds.has(line.number) && (
                            <RoundBadge
                                round={rounds.get(line.number)?.round ?? 1}
                                before={previous ? roundsBefore.get(rounds.get(line.number)?.at ?? -1) : rounds.get(line.number)?.round}
                                isOver={!!rounds.get(line.number)?.isOver}
                                isShort={(allLines[line.number - 1]?.length ?? 0) > longest - ROUND_ROOM}
                            />
                        )}
                    </div>
                ))}
            </div>
        </div>
    )
}

export default CodeSheet
