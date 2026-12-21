import React, { useRef } from 'react'
import { cn } from '@/lib/utils'
import { Layer } from '@/core/stepViews'
import { CODE, Metrics, Piece, Range, getCodeHeight, countLines, pageLines, toLines, toPieces } from '@/components/stage/geometry'
import { EASING, TIMING, getCodeLanding, useFilmParts, useStageMotion } from '@/components/stage/motion'
import CodeRow from '@/components/stage/CodeRow'
import ValueTile from '@/components/stage/ValueTile'

type CodeSheetProps = {
    layer: Layer
    // The same layer one step earlier, while the change from that step is on the screen.
    previous: Layer | null
    code: string
    metrics: Metrics
    // Parts of the code that a value flies to or from in this step.
    marks: Range[]
}

const keyOf = (range: Range) => `${range[0]}:${range[1]}`

// How much of code that is passed over still shows.
const SKIPPED_OPACITY = 0.32

const isSkipped = (layer: Layer, range: Range) => !!layer.skipped?.some(skipped => range[0] >= skipped[0] && range[1] <= skipped[1])

// Where the band behind the lines in focus stands.
const getBand = (code: string, layer: Layer, marks: Range[], metrics: Metrics) => {
    const { lines } = pageLines(toLines(code, toPieces(code, layer.codeRange, layer.subs, layer.focus, marks)))
    const focusLines = lines.flatMap((line, index) => line.pieces.some(piece => piece.inFocus) ? [index] : [])
    // from the first line with code in focus to the last one, empty lines in between included
    const count = focusLines.length > 0 ? focusLines[focusLines.length - 1] - focusLines[0] + 1 : 0
    return {
        top: CODE.padY + (focusLines[0] ?? 0) * metrics.line + 2,
        height: Math.max(count, 1) * metrics.line - 4,
        opacity: count > 0 && count <= 2 ? 1 : 0,
    }
}

// The mark on the part in focus. A call that gives its answer back marks nothing. A call that
// has paused marks the yield it will go on from.
const getMark = (layer: Layer) => {
    if (layer.status === 'returning') return null
    if (layer.status === 'paused') return 'bg-indigo-200 text-indigo-950'
    return layer.status === 'waiting' ? 'bg-amber-200 text-amber-950' : 'bg-yellow-300'
}

// The code of one layer. Parts that have a value are replaced by that value, in place,
// so the line reads like an equation being solved.
const CodeSheet: React.FC<CodeSheetProps> = ({ layer, previous, code, metrics, marks }) => {
    const bandRef = useRef<HTMLDivElement>(null)
    const linesRef = useRef<HTMLDivElement>(null)
    const motion = useStageMotion()
    // The code that is passed over is made of pieces of its own, so it can fade.
    const pieces = toPieces(code, layer.codeRange, layer.subs, layer.focus, [...marks, ...(layer.skipped ?? [])])
    const { lines, hasLinesAbove, hasLinesBelow } = pageLines(toLines(code, pieces))
    const isReturning = layer.status === 'returning'
    const isWaiting = layer.status === 'waiting'
    const isPaused = layer.status === 'paused'
    const band = getBand(code, layer, marks, metrics)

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
                    : <span key={keyOf(item.range)}>{item.text.replace(/\s+/g, ' ')}</span>}
            </CodeRow>
        )
    }

    return (
        <div
            className='relative min-w-0 flex-1 overflow-hidden rounded-xl bg-slate-50 font-code font-medium text-slate-800'
            style={{ height: getCodeHeight(countLines(code, layer.codeRange), metrics), fontSize: metrics.font, lineHeight: `${metrics.line}px` }}
        >
            <div
                ref={bandRef}
                aria-hidden='true'
                className={cn('absolute left-1.5 right-1.5 rounded-lg transition-colors', isReturning ? 'bg-emerald-100' : isPaused ? 'bg-indigo-50' : isWaiting ? 'bg-amber-50' : 'bg-yellow-100')}
                style={band}
            />
            {/* More lines above or below: three dots in the column of the line numbers. */}
            {hasLinesAbove && <span aria-hidden='true' className='absolute left-0 top-0 pr-3 text-right text-xs leading-3 text-slate-300' style={{ width: CODE.gutter }}>…</span>}
            {hasLinesBelow && <span aria-hidden='true' className='absolute bottom-0.5 left-0 pr-3 text-right text-xs leading-3 text-slate-300' style={{ width: CODE.gutter }}>…</span>}

            <div ref={linesRef} className='relative' style={{ paddingTop: CODE.padY }}>
                {lines.map(line => (
                    <div key={line.number} className='flex' style={{ height: metrics.line }}>
                        <span aria-hidden='true' className='shrink-0 select-none pr-3 text-right font-normal text-slate-300' style={{ width: CODE.gutter, fontSize: metrics.font * 0.8 }}>
                            {line.number}
                        </span>
                        <span className='flex items-center whitespace-pre'>
                            <CodeRow pieces={line.pieces} mark={getMark(layer)}>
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
                                                {piece.text}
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
                    </div>
                ))}
            </div>
        </div>
    )
}

export default CodeSheet
