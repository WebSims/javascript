import React from 'react'
import { cn } from '@/lib/utils'
import { Layer } from '@/core/stepViews'
import { CODE, Metrics, Piece, Range, describeRange, getCodeHeight, countLines, pageLines, toLines, toPieces } from '@/components/stage/geometry'
import { Tone } from '@/components/stage/colors'
import { EASING, TIMING, useStageMotion } from '@/components/stage/motion'
import ValueTile from '@/components/stage/ValueTile'

type CodeSheetProps = {
    layer: Layer
    // The same layer one step earlier, when the viewer just moved one step forward.
    previous: Layer | null
    code: string
    metrics: Metrics
    // Parts of the code that a value flies to or from in this step.
    marks: Range[]
}

const keyOf = (range: Range) => `${range[0]}:${range[1]}`

const getTone = (piece: Piece, isReturning: boolean): Tone => {
    if (isReturning && piece.inFocus) return 'answer'
    return piece.isFresh ? 'fresh' : 'value'
}

// The code of one layer. Parts that have a value are replaced by that value, in place,
// so the line reads like an equation being solved.
const CodeSheet: React.FC<CodeSheetProps> = ({ layer, previous, code, metrics, marks }) => {
    const { pace } = useStageMotion()
    const pieces = toPieces(code, layer.codeRange, layer.subs, layer.focus, marks)
    const { lines, hasLinesAbove, hasLinesBelow } = pageLines(toLines(code, pieces))
    const isReturning = layer.status === 'returning'
    const isWaiting = layer.status === 'waiting'

    const focusLines = lines.flatMap((line, index) => line.pieces.some(piece => piece.inFocus) ? [index] : [])
    const hasBand = focusLines.length > 0 && focusLines.length <= 2
    const bandLine = focusLines[0] ?? 0

    // A value that was not there one step ago grows out of the code it replaces.
    const getBefore = (piece: Piece) => {
        if (!previous || previous.subs.some(sub => keyOf(sub.range) === keyOf(piece.range))) return null
        return describeRange(code, piece.range, previous.subs, metrics)
    }

    return (
        <div
            className='relative min-w-0 flex-1 overflow-hidden rounded-xl bg-slate-50 font-code font-medium text-slate-800'
            style={{ height: getCodeHeight(countLines(code, layer.codeRange), metrics), fontSize: metrics.font, lineHeight: `${metrics.line}px` }}
        >
            <div
                aria-hidden='true'
                className={cn('absolute left-1.5 right-1.5 rounded-lg transition-colors', isReturning ? 'bg-emerald-100' : isWaiting ? 'bg-amber-50' : 'bg-yellow-100')}
                style={{
                    top: CODE.padY + bandLine * metrics.line + 2,
                    height: Math.max(focusLines.length, 1) * metrics.line - 4,
                    opacity: hasBand ? 1 : 0,
                    transition: `top ${TIMING.morph * pace}ms ${EASING.move}, height ${TIMING.morph * pace}ms ${EASING.move}, opacity 200ms`,
                }}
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
                                if (piece.isValue) {
                                    return (
                                        <ValueTile
                                            key={`value-${key}`}
                                            text={piece.text}
                                            tone={getTone(piece, isReturning)}
                                            objectRef={piece.ref}
                                            before={getBefore(piece)}
                                            anchor={{ 'data-code': key, ...(piece.inFocus ? { 'data-focus': '' } : {}) }}
                                        />
                                    )
                                }
                                if (!piece.inFocus || isReturning) {
                                    return <span key={key} data-code={key}>{piece.text}</span>
                                }
                                const isFirst = !line.pieces[index - 1]?.inFocus
                                const isLast = !line.pieces[index + 1]?.inFocus
                                return (
                                    <span
                                        key={key}
                                        data-code={key}
                                        data-focus=''
                                        className={cn(
                                            'py-1',
                                            isWaiting ? 'bg-amber-200 text-amber-950' : 'bg-yellow-300',
                                            isFirst && '-ml-1 rounded-l-md pl-1',
                                            isLast && '-mr-1 rounded-r-md pr-1',
                                        )}
                                    >
                                        {piece.text}
                                    </span>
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
