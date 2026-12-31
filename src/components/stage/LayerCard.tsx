import React, { useRef } from 'react'
import { Pause } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Layer, Shown } from '@/core/stepViews'
import { getKeptColor } from '@/components/stage/colors'
import { CARD, MEMORY, Metrics, Place, Range, TREE, countLines, fitValue, getCodeHeight, getNarrowHeight, getNarrowRowsIn, shorten, toSummary } from '@/components/stage/geometry'
import { COPY, TIMING, useFilmParts, useResultLanding } from '@/components/stage/motion'
import { useCardTitle } from '@/components/stage/words'
import { FAR_LOOK } from '@/components/stage/sight'
import CodeRow from '@/components/stage/CodeRow'
import CodeSheet from '@/components/stage/CodeSheet'
import MemoryPanel, { MemoryChips } from '@/components/stage/MemoryPanel'
import Sigil from '@/components/stage/Sigil'
import Token, { TokenText } from '@/components/stage/Token'
import ValueTile from '@/components/stage/ValueTile'
import { WAITING_FONT, fitLine } from '@/components/stage/waitingLine'

type LayerColor = { backgroundColor: string, textColor: string }

type LayerCardProps = {
    layer: Layer
    // The same layer one step earlier, while the change from that step is on the screen.
    previous: Layer | null
    code: string
    metrics: Metrics
    color: LayerColor
    place: Place
    height: number
    // Parts of the code that a value flies to or from in this step.
    marks: Range[]
    // The call that made this one, while it waits for this one's answer.
    caller: { layer: Layer, marks: Range[] } | null
    // true once the call has given its answer back
    isOver: boolean
    // How the card stood one step earlier, while the change from that step is on the screen.
    was: { hadCaller: boolean, isOver: boolean } | null
    // The card opens in this step, over the lines that are there: a copy that comes out of its
    // scroll, or out of its call when the scroll is too far away to see.
    opening: 'scroll' | 'call' | null
    // the mark of the function this card calls in this step, and in the step before
    calling: string | null
    called: string | null
}

const MAX_TITLE_LENGTH = 22
const MAX_RESULT_LENGTH = 14

// The strip with the caller's line: how far it stands in from the sides of the card, the paper
// beside its words, the room between its parts, and how wide a letter of its title is.
const STRIP = { inset: 20, pad: 16, gap: 12, letter: 9 }

const keyOf = (range: Range) => `${range[0]}:${range[1]}`

type WaitingLineProps = {
    layer: Layer
    code: string
    marks: Range[]
    // how wide the line can be, in pixels
    room: number
}

// The line a waiting call stopped on. The call it waits for is marked.
const WaitingLine: React.FC<WaitingLineProps> = ({ layer, code, marks, room }) => (
    <span data-waiting-line='' className='flex shrink-0 items-center whitespace-pre font-code font-medium leading-8' style={{ fontSize: WAITING_FONT }}>
        <CodeRow pieces={fitLine(toSummary(code, layer, marks), room)} mark='bg-amber-300 font-bold text-amber-950'>
            {piece => {
                const key = keyOf(piece.range)
                if (piece.value) return <ValueTile key={`value-${key}`} value={piece.value} anchor={{ 'data-summary': key }} />
                return <span key={key} data-summary={key} className={cn(!piece.inFocus && 'opacity-90')}>{piece.text}</span>
            }}
        </CodeRow>
    </span>
)

const Status: React.FC<{ layer: Layer, isOver: boolean }> = ({ layer, isOver }) => {
    const pillRef = useRef<HTMLSpanElement>(null)
    const landing = useResultLanding(layer.id)

    // The answer shows on the card when it has flown there from the code.
    useFilmParts(film => {
        if (landing > 0) film.add(pillRef.current, [{ opacity: 0 }, { opacity: 1 }], { at: landing, duration: 200 })
    })

    if (layer.failed && (layer.status === 'returning' || layer.status === 'done' || isOver)) {
        return <span data-failed='' className='rounded-full bg-rose-500 px-3 py-0.5 text-sm font-semibold text-white shadow-xs'>ended by an error</span>
    }
    if (layer.result && (layer.status === 'returning' || isOver)) {
        return (
            <span
                ref={pillRef}
                data-result=''
                className='flex items-center gap-2 rounded-full bg-emerald-500 py-0.5 pl-3 pr-1 text-sm font-semibold text-white shadow-xs'
            >
                {layer.status === 'returning' ? 'gives back' : 'gave back'}
                <Token value={layer.result} data-result-value='' className='text-sm leading-5'>
                    <TokenText value={layer.result} text={fitValue(layer.result, MAX_RESULT_LENGTH)} />
                </Token>
            </span>
        )
    }
    // a call that ends without an answer (no return, or a return with no value) says so at once
    if (layer.status === 'done' || isOver || layer.status === 'returning') {
        return <span data-finished='' className='rounded-full bg-slate-100 px-3 py-0.5 text-sm font-semibold text-slate-600'>finished</span>
    }
    if (layer.status === 'waiting') {
        return <span className='rounded-full bg-amber-300 px-3 py-0.5 text-sm font-semibold text-amber-950'>waiting</span>
    }
    if (layer.status === 'paused') {
        return (
            <span className='flex items-center gap-1 rounded-full bg-indigo-200 py-0.5 pl-2 pr-3 text-sm font-semibold text-indigo-950'>
                <Pause aria-hidden='true' className='h-3.5 w-3.5' fill='currentColor' strokeWidth={0} />
                paused
            </span>
        )
    }
    return (
        <span className='flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-0.5 text-sm font-semibold text-emerald-800'>
            <span className='h-2 w-2 animate-pulse rounded-full bg-emerald-500' />
            running
        </span>
    )
}

// A call that is over steps back a little: it shrinks and fades, and stays on the canvas.
// A call that has paused only rests: it steps back half as far, and its memory stays as it is.
type Look = 'on' | 'paused' | 'over'
const LOOKS: Record<Look, { className: string, frame: Keyframe }> = {
    on: { className: '', frame: { transform: 'scale(1)', opacity: 1, filter: 'saturate(1)' } },
    paused: { className: '[transform:scale(0.98)] opacity-90 saturate-[0.85]', frame: { transform: 'scale(0.98)', opacity: 0.9, filter: 'saturate(0.85)' } },
    over: { className: '[transform:scale(0.96)] opacity-80 saturate-[0.75]', frame: { transform: 'scale(0.96)', opacity: 0.8, filter: 'saturate(0.75)' } },
}
const OVER_LOOK = LOOKS.over.className
const OVER_FRAMES = [LOOKS.on.frame, LOOKS.over.frame]

const getLook = (layer: Layer, isOver: boolean): Look => isOver ? 'over' : layer.status === 'paused' ? 'paused' : 'on'

// How small a card is on the screen: the camera's zoom times the card's own scale. The canvas
// sets `--zoom`, the card sets `--scale`.
const ON_SCREEN = 'var(--zoom, 1) * var(--scale, 1)'

type FarLookProps = {
    title: string
    // the answer the call gave back, if it has given one
    result?: Shown
    color: LayerColor
    // only the colour: the card is too small on the screen for a name
    isBare?: boolean
    style?: React.CSSProperties
}

// A card seen from far away. It is too small to read, so it shows only its name and its answer.
const FarLook: React.FC<FarLookProps> = ({ title, result, color, isBare, style }) => (
    <div
        aria-hidden='true'
        className='pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-6 rounded-2xl border-t-[24px] bg-white text-slate-800 shadow-lg'
        style={{ borderColor: color.backgroundColor, ...style }}
    >
        {!isBare && <span className='max-w-full truncate px-6 text-6xl font-bold'>{shorten(title, 16)}</span>}
        {!isBare && result && (
            <Token value={result} className='text-6xl leading-[1.4]'>
                <TokenText value={result} text={fitValue(result, 10)} />
            </Token>
        )}
    </div>
)

type FarCardProps = Omit<FarLookProps, 'style'> & {
    id: number
    place: Place
    width: number
    height: number
}

// A call that is too small on the screen to read: the far look alone stands in for its card.
// The canvas draws it in place of the card, so a run with very many calls stays light.
export const FarCard = React.memo<FarCardProps>(({ id, place, width, height, ...look }) => (
    <div
        data-far={id}
        className='absolute left-0 top-0 origin-top-left'
        style={{ width, height, transform: `translate(${place.x}px, ${place.y}px) scale(${place.scale})` }}
    >
        <FarLook {...look} />
    </div>
))
FarCard.displayName = 'FarCard'

// The soft light behind the card the computer works on now.
const SHADOW = '0 1px 3px rgba(15, 23, 42, 0.12), 0 14px 32px -10px rgba(15, 23, 42, 0.22)'
const LIT_SHADOW = `0 0 40px 4px rgba(251, 191, 36, 0.32), ${SHADOW}`

// One call on the canvas: the main program that runs, or one call of a function. It is a plain
// card, made out of a scroll when the scroll is run: a copy of its code, with its own memory.
// A card whose call has finished looks the same at every later step, so it is drawn once.
const LayerCard = React.memo<LayerCardProps>(({ layer, previous, code, metrics, color, place, height, marks, caller, isOver, was, opening, calling, called }) => {
    const title = useCardTitle(layer.title, layer.depth)
    const callerTitle = useCardTitle(caller?.layer.title ?? '', caller?.layer.depth ?? 1)
    const callerName = shorten(callerTitle, MAX_TITLE_LENGTH)
    const lineRoom = metrics.cardWidth - 2 * (STRIP.inset + STRIP.pad) - callerName.length * STRIP.letter - STRIP.gap
    const tabRef = useRef<HTMLDivElement>(null)
    const bodyRef = useRef<HTMLDivElement>(null)
    const shellRef = useRef<HTMLDivElement>(null)
    const glowRef = useRef<HTMLDivElement>(null)
    const memoryRef = useRef<HTMLDivElement>(null)

    // Memory that a function can still use does not step back with its card: it stays alive.
    const isKept = layer.keptFor !== undefined
    const wasKept = previous ? previous.keptFor !== undefined : isKept
    const keptNumber = isKept ? layer.memory.find(cell => cell.kept !== undefined)?.kept : undefined

    // How far back the card's body stands now, and how far it stood one step earlier.
    const look = getLook(layer, isOver)
    const lookBefore = previous ? getLook(previous, was ? was.isOver : isOver) : look

    const { isNarrow } = metrics
    // the computer works on this card now
    const isLit = !isOver && (layer.status === 'running' || layer.status === 'returning')
    const lineCount = countLines(code, layer.codeRange)
    // On a narrow screen memory stands under the code, in as many rows as the card has room for.
    const narrowRows = isNarrow ? getNarrowRowsIn(height, lineCount, metrics) : 1
    const narrowHeight = getNarrowHeight(narrowRows)

    useFilmParts(film => {
        const stepsBack = !!was && isOver && !was.isOver
        // Memory that stays alive comes forward while its card steps back, and light goes out
        // from behind it: this is what the function takes along.
        if (isKept && !wasKept) {
            // The light is as big as memory is now.
            if (glowRef.current && memoryRef.current) glowRef.current.style.height = `${memoryRef.current.offsetHeight}px`
            film.add(
                memoryRef.current,
                [{ transform: 'scale(1)' }, { transform: 'scale(1.09)', offset: 0.45 }, { transform: 'scale(1)' }],
                { duration: TIMING.keep, easing: 'ease-in-out' },
            )
            film.add(
                glowRef.current,
                [{ opacity: 0, transform: 'scale(1)' }, { opacity: 0.6, transform: 'scale(1.04)', offset: 0.35 }, { opacity: 0, transform: 'scale(1.3)' }],
                { duration: TIMING.keep, easing: 'ease-out' },
            )
        }
        // Memory that no function can reach any more steps back like the rest of its card.
        if (!isKept && wasKept && isOver && !stepsBack) film.add(shellRef.current, OVER_FRAMES, { duration: TIMING.move, easing: 'ease-out' })
        if (!was) return
        // The caller's line comes up onto the tab when the caller starts to wait for this call.
        if (caller && !was.hadCaller) {
            film.add(
                tabRef.current,
                [{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'translateY(0)' }],
                opening === 'scroll' ? { at: COPY.rise + COPY.move, duration: COPY.link, easing: 'ease-out' } : { duration: TIMING.move, easing: 'ease-out' },
            )
        }
        // A call that is over steps back a little.
        if (stepsBack && !isKept) film.add(shellRef.current, OVER_FRAMES, { duration: TIMING.move, easing: 'ease-out' })
    })

    // The body steps back when the call is over, rests when it pauses and comes forward again
    // when it wakes up.
    useFilmParts(film => {
        if (look !== lookBefore) film.add(bodyRef.current, [LOOKS[lookBefore].frame, LOOKS[look].frame], { duration: TIMING.move, easing: 'ease-out' })
    })

    const codeHeight = getCodeHeight(lineCount, metrics)
    const bodyHeight = height - CARD.header - 2 * CARD.pad

    const memoryStyle: React.CSSProperties = isNarrow
        ? {
            left: CARD.pad,
            right: CARD.pad,
            top: CARD.header + CARD.pad + codeHeight + MEMORY.gap,
            height: narrowHeight,
        }
        : {
            left: metrics.cardWidth - CARD.pad - metrics.memoryWidth,
            top: CARD.header + CARD.pad,
            width: metrics.memoryWidth,
            maxHeight: Math.max(bodyHeight, MEMORY.head),
        }

    return (
        <div
            data-layer={layer.id}
            className={cn('absolute left-0 top-0 origin-top-left', opening && 'z-1')}
            style={{
                width: metrics.cardWidth,
                transform: `translate(${place.x}px, ${place.y}px) scale(${place.scale})`,
                '--scale': place.scale,
            } as React.CSSProperties}
        >
            {/* The line of the caller that waits for this call, so it stays in view while this call runs. */}
            {caller && (
                <div
                    ref={tabRef}
                    data-tab-of={caller.layer.id}
                    className='absolute flex items-center rounded-t-xl bg-white text-slate-800 shadow-md'
                    style={{ top: -TREE.rise, height: TREE.rise, left: STRIP.inset, right: STRIP.inset, paddingInline: STRIP.pad, gap: STRIP.gap }}
                >
                    <span className='min-w-0 truncate text-base font-semibold'>
                        {callerName}
                    </span>
                    <WaitingLine layer={caller.layer} code={code} marks={caller.marks} room={lineRoom} />
                    <MemoryChips layer={caller.layer} />
                </div>
            )}

            {/* isolate: the values in the boxes stay under the far look */}
            <div className='relative isolate'>
                <div ref={bodyRef} className={cn('relative origin-center', LOOKS[look].className)}>
                    <section
                        aria-label={`${title}, ${isOver ? 'finished' : layer.status}`}
                        className='relative overflow-hidden rounded-2xl bg-white text-slate-900 transition-shadow duration-500'
                        style={{ height, boxShadow: isLit ? LIT_SHADOW : SHADOW }}
                    >
                        <header
                            className='flex items-center gap-3 px-4'
                            style={{ height: CARD.header }}
                        >
                            {/* the sigil of the scroll that this card runs a copy of */}
                            {layer.fn && <Sigil mark={layer.fn.mark} className='-mr-1 text-[17px]' />}
                            <h2 data-title='' className='min-w-0 truncate text-xl font-semibold'>
                                {shorten(title, MAX_TITLE_LENGTH)}
                            </h2>
                            <span className='ml-auto shrink-0'>
                                <Status layer={layer} isOver={isOver} />
                            </span>
                        </header>
                        <div className='flex' style={{ padding: CARD.pad, gap: MEMORY.gap }}>
                            <CodeSheet layer={layer} previous={previous} code={code} metrics={metrics} marks={marks} calling={calling} called={called} />
                            {!isNarrow && <div className='shrink-0' style={{ width: metrics.memoryWidth }} />}
                        </div>
                    </section>
                </div>

                {/* Memory stands over the card, as big as the card, so it can stay as it is while the card steps back. */}
                <div ref={shellRef} className={cn('pointer-events-none absolute inset-0 origin-center', isOver && !isKept && OVER_LOOK)}>
                    {(isKept || wasKept) && (
                        <div
                            ref={glowRef}
                            aria-hidden='true'
                            className='absolute rounded-3xl opacity-0 blur-md'
                            style={{ ...memoryStyle, backgroundColor: getKeptColor(keptNumber ?? 0) }}
                        />
                    )}
                    <MemoryPanel
                        ref={memoryRef}
                        layer={layer}
                        previous={previous}
                        isNarrow={isNarrow}
                        isCalling={calling !== null || layer.status === 'waiting'}
                        width={isNarrow ? metrics.cardWidth - 2 * CARD.pad : metrics.memoryWidth}
                        rows={narrowRows}
                        style={memoryStyle}
                    />
                </div>
            </div>

            {/* Seen from far away, the far look comes over the card. */}
            <FarLook
                title={title}
                result={layer.status === 'returning' || isOver ? layer.result : undefined}
                color={color}
                style={{ opacity: `calc((${FAR_LOOK.from} - ${ON_SCREEN}) * ${FAR_LOOK.rise})` }}
            />

            {/* The paper of the scroll, over the card while it comes out of that scroll. */}
            <div data-morph='' aria-hidden='true' className='pointer-events-none absolute inset-0 rounded-2xl bg-amber-300 opacity-0' />
        </div>
    )
})
LayerCard.displayName = 'LayerCard'

export default LayerCard
