import React from 'react'
import { cn } from '@/lib/utils'
import { Layer } from '@/core/stepViews'
import { CARD, MEMORY, Metrics, Point, Range, countLines, fitValue, getCodeHeight, shorten, toSummary } from '@/components/stage/geometry'
import { EASING, TIMING, useIsAwaitingResult, useStageMotion } from '@/components/stage/motion'
import CodeSheet from '@/components/stage/CodeSheet'
import MemoryPanel, { MemoryChips } from '@/components/stage/MemoryPanel'
import Token, { TokenText } from '@/components/stage/Token'
import ValueTile from '@/components/stage/ValueTile'

type LayerCardProps = {
    layer: Layer
    // The same layer one step earlier, when the viewer just moved one step forward.
    previous: Layer | null
    code: string
    metrics: Metrics
    color: { backgroundColor: string, textColor: string }
    position: Point
    height: number
    visibleHeight: number
    // Parts of the code that a value flies to or from in this step.
    marks: Range[]
    isLeaving: boolean
    // While the viewer drags the stack around, cards follow at once.
    isHeld: boolean
}

const MAX_TITLE_LENGTH = 22
const MAX_RESULT_LENGTH = 14

const keyOf = (range: Range) => `${range[0]}:${range[1]}`

type WaitingLineProps = {
    layer: Layer
    code: string
    marks: Range[]
}

// The line a waiting layer stopped on. The call it waits for is marked.
const WaitingLine: React.FC<WaitingLineProps> = ({ layer, code, marks }) => (
    <span className='min-w-12 shrink truncate font-code text-[15px] font-medium leading-8 animate-in fade-in duration-500'>
        {toSummary(code, layer, marks).map((piece, index, pieces) => {
            const key = keyOf(piece.range)
            if (piece.value) {
                return (
                    <span key={`value-${key}`} className={cn(piece.inFocus && 'bg-amber-300 py-1.5')}>
                        <ValueTile value={piece.value} isSmall anchor={{ 'data-summary': key }} />
                    </span>
                )
            }
            if (!piece.inFocus) return <span key={key} data-summary={key} className='opacity-90'>{piece.text}</span>
            return (
                <span
                    key={key}
                    data-summary={key}
                    className={cn(
                        'bg-amber-300 py-1.5 font-bold text-amber-950',
                        !pieces[index - 1]?.inFocus && 'rounded-l-md pl-1.5',
                        !pieces[index + 1]?.inFocus && 'rounded-r-md pr-1.5',
                    )}
                >
                    {piece.text}
                </span>
            )
        })}
    </span>
)

const Status: React.FC<{ layer: Layer }> = ({ layer }) => {
    const isAwaited = useIsAwaitingResult(layer.id)

    if (layer.status === 'returning') {
        return (
            <span
                data-result=''
className={cn('flex items-center gap-2 rounded-full bg-emerald-500 py-0.5 pl-3 pr-1 text-sm font-semibold text-white shadow-sm transition-opacity duration-200', isAwaited && 'opacity-0')}
            >
                gives back
                {layer.result && <Token value={layer.result} className='text-sm leading-5'><TokenText value={layer.result} text={fitValue(layer.result, MAX_RESULT_LENGTH)} /></Token>}
            </span>
        )
    }
    if (layer.status === 'done') {
        return <span className='rounded-full bg-white/90 px-3 py-0.5 text-sm font-semibold text-slate-800'>finished</span>
    }
    return (
        <span className='flex items-center gap-1.5 rounded-full bg-white/90 px-3 py-0.5 text-sm font-semibold text-slate-800'>
            <span className='h-2 w-2 animate-pulse rounded-full bg-emerald-500' />
            running
        </span>
    )
}

// One layer of the program: the main program, or one call of a function.
// A card with the layer's name on top, its code, and its own memory floating in front.
const LayerCard: React.FC<LayerCardProps> = ({ layer, previous, code, metrics, color, position, height, visibleHeight, marks, isLeaving, isHeld }) => {
    const { pace } = useStageMotion()
    const isWaiting = layer.status === 'waiting'
    const move = TIMING.move * pace
    const codeHeight = getCodeHeight(countLines(code, layer.codeRange), metrics)
    const bodyHeight = visibleHeight - CARD.header - 2 * CARD.pad

    const memoryStyle: React.CSSProperties = metrics.isNarrow
        ? { left: CARD.pad, right: CARD.pad, top: CARD.header + CARD.pad + codeHeight + MEMORY.gap, height: MEMORY.narrowHeight }
        : { right: CARD.pad, top: CARD.header + CARD.pad, width: MEMORY.width, maxHeight: Math.max(bodyHeight, MEMORY.head) }

    return (
        <div
            data-layer={layer.id}
            aria-hidden={isLeaving}
            className={cn('absolute left-0 top-0 origin-top-left [transform-style:preserve-3d]', isLeaving && 'pointer-events-none')}
            style={{
                width: metrics.cardWidth,
                transform: `translate3d(${position.x}px, ${position.y}px, ${position.z}px)`,
                transition: isHeld ? 'none' : `transform ${move}ms ${EASING.move}`,
            }}
        >
            <section
                aria-label={`${layer.title}, ${layer.status}`}
                className={cn(
                    'relative overflow-hidden rounded-2xl border bg-white transition-[height,box-shadow]',
                    isWaiting ? 'border-slate-200 shadow-lg' : 'border-slate-300 shadow-2xl',
                )}
                style={{ height: visibleHeight, transitionDuration: `${move}ms`, transitionTimingFunction: EASING.move }}
            >
                <header
                    className='flex items-center gap-3 px-4'
                    style={{ height: CARD.header, backgroundColor: color.backgroundColor, color: color.textColor }}
                >
                    <h3 data-title='' className={cn('shrink-0 text-lg font-bold', layer.depth > 0 && 'font-code')}>
                        {shorten(layer.title, MAX_TITLE_LENGTH)}
                    </h3>
                    {isWaiting && <WaitingLine layer={layer} code={code} marks={marks} />}
                    {isWaiting && <MemoryChips layer={layer} textColor={color.textColor} />}
                    {!isWaiting && (
                        <span className='ml-auto shrink-0'>
                            <Status layer={layer} />
                        </span>
                    )}
                </header>
                <div className='flex' style={{ padding: CARD.pad, gap: MEMORY.gap, height: height - CARD.header }}>
                    <CodeSheet layer={layer} previous={previous} code={code} metrics={metrics} marks={marks} />
                    {!metrics.isNarrow && <div className='shrink-0' style={{ width: MEMORY.width }} />}
                </div>
            </section>

            <MemoryPanel
                layer={layer}
                previous={previous}
                isNarrow={metrics.isNarrow}
                style={{ ...memoryStyle, transform: `translateZ(${MEMORY.lift}px)` }}
            />

            {/* Covers the card while it grows out of a call or shrinks back into it. */}
            <div
                data-morph=''
                aria-hidden='true'
                className='pointer-events-none absolute inset-0 rounded-2xl bg-amber-300 opacity-0'
                style={{ transform: `translateZ(${MEMORY.lift + 1}px)` }}
            />
        </div>
    )
}

export default LayerCard
