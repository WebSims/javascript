import React, { useRef } from 'react'
import { cn } from '@/lib/utils'
import { Layer } from '@/core/stepViews'
import { CODE, Metrics, Piece, Range, describeRange, getCodeHeight, countLines, pageLines, toLines, toPieces } from '@/components/stage/geometry'
import { EASING, TIMING, getCodeLanding, useFilmParts, useStageMotion } from '@/components/stage/motion'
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

// Where the band behind the lines in focus stands.
const getBand = (code: string, layer: Layer, marks: Range[], metrics: Metrics) => {
    const { lines } = pageLines(toLines(code, toPieces(code, layer.codeRange, layer.subs, layer.focus, marks)))
    const focusLines = lines.flatMap((line, index) => line.pieces.some(piece => piece.inFocus) ? [index] : [])
    return {
        top: CODE.padY + (focusLines[0] ?? 0) * metrics.line + 2,
        height: Math.max(focusLines.length, 1) * metrics.line - 4,
        opacity: focusLines.length > 0 && focusLines.length <= 2 ? 1 : 0,
    }
}

type PlainProps = {
    piece: Piece
    isMarked: boolean
    isWaiting: boolean
    isFirst: boolean
    isLast: boolean
    // false for a copy of the code that only stands in for what was there: nothing flies to it
    hasAnchor: boolean
}

// A stretch of code as written. The part in focus is marked.
const Plain: React.FC<PlainProps> = ({ piece, isMarked, isWaiting, isFirst, isLast, hasAnchor }) => (
    <span
        {...(hasAnchor ? { 'data-code': keyOf(piece.range) } : {})}
        {...(hasAnchor && isMarked ? { 'data-focus': '' } : {})}
        className={cn(
            isMarked && 'py-1',
            isMarked && (isWaiting ? 'bg-amber-200 text-amber-950' : 'bg-yellow-300'),
            isMarked && isFirst && '-ml-1 rounded-l-md pl-1',
            isMarked && isLast && '-mr-1 rounded-r-md pr-1',
        )}
    >
        {piece.text}
    </span>
)

// The code of one layer. Parts that have a value are replaced by that value, in place,
// so the line reads like an equation being solved.
const CodeSheet: React.FC<CodeSheetProps> = ({ layer, previous, code, metrics, marks }) => {
    const bandRef = useRef<HTMLDivElement>(null)
    const motion = useStageMotion()
    const pieces = toPieces(code, layer.codeRange, layer.subs, layer.focus, marks)
    const { lines, hasLinesAbove, hasLinesBelow } = pageLines(toLines(code, pieces))
    const isReturning = layer.status === 'returning'
    const isWaiting = layer.status === 'waiting'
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

    // A value that was not there one step ago grows out of the code it replaces.
    const getBefore = (piece: Piece) => {
        if (!previous || previous.subs.some(sub => keyOf(sub.range) === keyOf(piece.range))) return null
        return describeRange(code, piece.range, previous.subs, metrics)
    }

    // The code a value replaces, as it stood one step ago. It stays in view until the value lands.
    const getGhost = (piece: Piece) => {
        if (!previous) return null
        const old = toPieces(code, piece.range, previous.subs, layer.focus, marks)
        return old.map((item, index) => item.value
            ? <ValueTile key={keyOf(item.range)} value={item.value} />
            : (
                <Plain
                    key={keyOf(item.range)}
                    piece={{ ...item, text: item.text.replace(/\s+/g, ' ') }}
                    isMarked={item.inFocus && !isReturning}
                    isWaiting={isWaiting}
                    isFirst={!old[index - 1]?.inFocus}
                    isLast={!old[index + 1]?.inFocus}
                    hasAnchor={false}
                />
            ))
    }

    return (
        <div
            className='relative min-w-0 flex-1 overflow-hidden rounded-xl bg-slate-50 font-code font-medium text-slate-800'
            style={{ height: getCodeHeight(countLines(code, layer.codeRange), metrics), fontSize: metrics.font, lineHeight: `${metrics.line}px` }}
        >
            <div
                ref={bandRef}
                aria-hidden='true'
                className={cn('absolute left-1.5 right-1.5 rounded-lg transition-colors', isReturning ? 'bg-emerald-100' : isWaiting ? 'bg-amber-50' : 'bg-yellow-100')}
                style={band}
            />
            {hasLinesAbove && <span aria-hidden='true' className='absolute left-3 top-0 text-xs leading-3 text-slate-300'>…</span>}
            {hasLinesBelow && <span aria-hidden='true' className='absolute bottom-0.5 left-3 text-xs leading-3 text-slate-300'>…</span>}

            <div className='relative' style={{ paddingTop: CODE.padY }}>
                {lines.map(line => (
                    <div key={line.number} className='flex' style={{ height: metrics.line }}>
                        <span aria-hidden='true' className='shrink-0 select-none pr-3 text-right font-normal text-slate-300' style={{ width: CODE.gutter, fontSize: metrics.font * 0.8 }}>
                            {line.number}
                        </span>
                        <span className='whitespace-pre'>
                            {line.pieces.map((piece, index) => {
                                const key = keyOf(piece.range)
                                if (piece.value) {
                                    const before = getBefore(piece)
                                    const at = before ? getCodeLanding(motion, layer.id, piece.range) : 0
                                    return (
                                        <ValueTile
                                            key={`value-${key}`}
                                            value={piece.value}
                                            isNow={piece.isFresh}
                                            before={before}
                                            ghost={at > 0 ? getGhost(piece) : undefined}
                                            at={at}
                                            anchor={{ 'data-code': key, ...(piece.inFocus ? { 'data-focus': '' } : {}) }}
                                        />
                                    )
                                }
                                return (
                                    <Plain
                                        key={key}
                                        piece={piece}
                                        isMarked={piece.inFocus && !isReturning}
                                        isWaiting={isWaiting}
                                        isFirst={!line.pieces[index - 1]?.inFocus}
                                        isLast={!line.pieces[index + 1]?.inFocus}
                                        hasAnchor
                                    />
                                )
                            })}
                        </span>
                    </div>
                ))}
            </div>
        </div>
    )
}

export default CodeSheet
