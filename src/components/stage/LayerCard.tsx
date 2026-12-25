import React, { useRef } from 'react'
import { Pause } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Layer, Shown } from '@/core/stepViews'
import { getKeptColor } from '@/components/stage/colors'
import { CARD, MEMORY, Metrics, Place, Range, TREE, countLines, fitValue, getCardHeightAt, getCardWidth, getCodeHeight, getMemoryRoom, getNarrowHeight, getNarrowRowsIn, isMemoryOpen, shorten, toSummary } from '@/components/stage/geometry'
import { EASING, TIMING, useFilmParts, useResultLanding } from '@/components/stage/motion'
import { useCardTitle } from '@/components/stage/words'
import { FAR_LOOK } from '@/components/stage/sight'
import CodeRow from '@/components/stage/CodeRow'
import CodeSheet from '@/components/stage/CodeSheet'
import MemoryPanel, { MemoryChips } from '@/components/stage/MemoryPanel'
import Paper from '@/components/stage/Paper'
import { MAIN_PAPER, PAPERS } from '@/components/stage/paper'
import Token, { FunctionSeal, TokenText } from '@/components/stage/Token'
import ValueTile from '@/components/stage/ValueTile'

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
    caller: { layer: Layer, color: LayerColor, marks: Range[] } | null
    // true once the call has given its answer back
    isOver: boolean
    // How the card stood one step earlier, while the change from that step is on the screen.
    was: { hadCaller: boolean, isOver: boolean } | null
}

const MAX_TITLE_LENGTH = 22
const MAX_RESULT_LENGTH = 14

const keyOf = (range: Range) => `${range[0]}:${range[1]}`

type WaitingLineProps = {
    layer: Layer
    code: string
    marks: Range[]
}

// The line a waiting call stopped on. The call it waits for is marked. A line that is too long
// for the tab fades out at its end.
const WaitingLine: React.FC<WaitingLineProps> = ({ layer, code, marks }) => (
    <span className='flex min-w-12 shrink items-center overflow-hidden whitespace-pre pr-3 font-code text-[15px] font-medium leading-8 [mask-image:linear-gradient(to_right,black_calc(100%-0.75rem),transparent)]'>
        <CodeRow pieces={toSummary(code, layer, marks)} mark='bg-amber-300 font-bold text-amber-950'>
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
        return <span data-finished='' className='rounded-full bg-white/90 px-3 py-0.5 text-sm font-semibold text-slate-800'>finished</span>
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
        <span className='flex items-center gap-1.5 rounded-full bg-white/90 px-3 py-0.5 text-sm font-semibold text-slate-800'>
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
    isMain: boolean
    // the answer the call gave back, if it has given one
    result?: Shown
    color: LayerColor
    // only the colour: the card is too small on the screen for a name
    isBare?: boolean
    style?: React.CSSProperties
}

// A card seen from far away. It is too small to read, so it shows only its name and its answer.
const FarLook: React.FC<FarLookProps> = ({ title, isMain, result, color, isBare, style }) => (
    <div
        aria-hidden='true'
        className='pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-6 rounded-2xl transition-colors duration-500'
        style={{ backgroundColor: color.backgroundColor, color: color.textColor, ...style }}
    >
        {!isBare && <span className={cn('max-w-full truncate px-6 text-6xl font-bold', !isMain && 'font-code')}>{shorten(title, 16)}</span>}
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

// One call on the canvas: the main program, or one call of a function.
// A card with the call's name on top, its code, and its own memory.
// A card whose call has finished looks the same at every later step, so it is drawn once.
const LayerCard = React.memo<LayerCardProps>(({ layer, previous, code, metrics, color, place, height, marks, caller, isOver, was }) => {
    const title = useCardTitle(layer.title, layer.depth)
    const callerTitle = useCardTitle(caller?.layer.title ?? '', caller?.layer.depth ?? 1)
    const cardRef = useRef<HTMLDivElement>(null)
    const tabRef = useRef<HTMLDivElement>(null)
    const sectionRef = useRef<HTMLElement>(null)
    const bodyRef = useRef<HTMLDivElement>(null)
    const shellRef = useRef<HTMLDivElement>(null)
    const glowRef = useRef<HTMLDivElement>(null)
    const headerRef = useRef<HTMLElement>(null)
    const paperRef = useRef<HTMLDivElement>(null)
    const memoryRef = useRef<HTMLDivElement>(null)

    // Memory that a function can still use does not step back with its card: it stays alive.
    const isKept = layer.keptFor !== undefined
    const wasKept = previous ? previous.keptFor !== undefined : isKept
    const keptNumber = isKept ? layer.memory.find(cell => cell.kept !== undefined)?.kept : undefined

    // How far back the card's body stands now, and how far it stood one step earlier.
    const look = getLook(layer, isOver)
    const lookBefore = previous ? getLook(previous, was ? was.isOver : isOver) : look

    const { isNarrow } = metrics
    const memoryRoom = getMemoryRoom(metrics)
    const hasMemory = isMemoryOpen(layer)
    const hadMemory = previous ? isMemoryOpen(previous) : hasMemory
    const lineCount = countLines(code, layer.codeRange)
    // On a narrow screen memory stands under the code, in as many rows as the card has room for.
    const narrowRows = isNarrow ? getNarrowRowsIn(height, lineCount, metrics) : 1
    const narrowHeight = getNarrowHeight(narrowRows)
    // How tall the card is drawn: on a narrow screen it ends under its code while memory is shut.
    const getHeight = (has: boolean) => getCardHeightAt(height, lineCount, metrics, has)
    // Memory that is shut is behind the code, where none of it shows: at the left of its place,
    // or above it on a narrow screen.
    const shut = isNarrow
        ? { transform: `translateY(${-(MEMORY.gap + narrowHeight)}px)`, clipPath: `inset(${narrowHeight}px -40px -40px -40px)` }
        : { transform: `translateX(${-memoryRoom}px)`, clipPath: `inset(-40px -40px -40px ${metrics.memoryWidth}px)` }

    useFilmParts(film => {
        // Memory opens: the card grows to the right, or down on a narrow screen, and memory
        // slides out from behind the code. The camera moves over as much, so the two stay in
        // the middle of the screen together.
        if (hadMemory !== hasMemory) {
            const timing = { duration: TIMING.camera, easing: EASING.camera }
            const open = isNarrow
                ? { transform: 'translateY(0px)', clipPath: `inset(${-MEMORY.gap}px -40px -40px -40px)` }
                : { transform: 'translateX(0px)', clipPath: `inset(-40px -40px -40px ${-MEMORY.gap}px)` }
            if (isNarrow) film.add(sectionRef.current, [hadMemory, hasMemory].map(has => ({ height: `${getHeight(has)}px` })), timing)
            else film.add(cardRef.current, [hadMemory, hasMemory].map(has => ({ width: `${getCardWidth(metrics, has)}px` })), timing)
            film.add(memoryRef.current, [hadMemory ? open : shut, hasMemory ? open : shut], timing)
        }
        const stepsBack = !!was && isOver && !was.isOver
        // Memory that stays alive comes forward while its card steps back, and a ring goes out
        // from it: this is what the function takes along.
        if (isKept && !wasKept) {
            // The ring is as big as memory is now.
            if (glowRef.current && memoryRef.current) glowRef.current.style.height = `${memoryRef.current.offsetHeight}px`
            film.add(
                memoryRef.current,
                [{ transform: 'scale(1)' }, { transform: 'scale(1.09)', offset: 0.45 }, { transform: 'scale(1)' }],
                { duration: TIMING.keep, easing: 'ease-in-out' },
            )
            film.add(
                glowRef.current,
                [{ opacity: 0, transform: 'scale(1)' }, { opacity: 0.9, transform: 'scale(1.04)', offset: 0.35 }, { opacity: 0, transform: 'scale(1.3)' }],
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
                { duration: TIMING.move, easing: 'ease-out' },
            )
        }
        // A call that is over steps back a little.
        if (stepsBack && !isKept) film.add(shellRef.current, OVER_FRAMES, { duration: TIMING.move, easing: 'ease-out' })
    })

    // The main program starts to run: its scroll turns into the running card, in the same place.
    const startsToRun = !!previous?.isScroll && !layer.isScroll
    useFilmParts(film => {
        if (!startsToRun) return
        const timing = { duration: TIMING.move, easing: 'ease-out' }
        film.add(sectionRef.current, [{ backgroundColor: 'rgba(255, 255, 255, 0)', borderColor: 'transparent', boxShadow: 'none' }, {}], timing)
        film.add(headerRef.current, [{ backgroundColor: 'transparent', color: PAPERS.main.ink }, {}], timing)
        film.add(paperRef.current, [{ opacity: 1 }, { opacity: 0 }], timing)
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
            ...(hasMemory ? null : shut),
        }
        : {
            // Placed from the left: it keeps its place while the card grows.
            left: metrics.cardWidth - CARD.pad - metrics.memoryWidth,
            top: CARD.header + CARD.pad,
            width: metrics.memoryWidth,
            maxHeight: Math.max(bodyHeight, MEMORY.head),
            ...(hasMemory ? null : shut),
        }

    return (
        <div
            ref={cardRef}
            data-layer={layer.id}
            className='absolute left-0 top-0 origin-top-left'
            style={{
                width: getCardWidth(metrics, hasMemory),
                transform: `translate(${place.x}px, ${place.y}px) scale(${place.scale})`,
                '--scale': place.scale,
            } as React.CSSProperties}
        >
            {/* The line of the caller that waits for this call, so it stays in view while this call runs. */}
            {caller && (
                <div
                    ref={tabRef}
                    data-tab-of={caller.layer.id}
                    className='absolute left-5 right-5 flex items-center gap-3 rounded-t-xl px-4 shadow-md'
                    style={{ top: -TREE.rise, height: TREE.rise, backgroundColor: caller.color.backgroundColor, color: caller.color.textColor }}
                >
                    <span className={cn('shrink-0 text-sm font-bold opacity-90', caller.layer.depth > 0 && 'font-code')}>
                        {shorten(callerTitle, MAX_TITLE_LENGTH)}
                    </span>
                    <WaitingLine layer={caller.layer} code={code} marks={caller.marks} />
                    <MemoryChips layer={caller.layer} textColor={caller.color.textColor} />
                </div>
            )}

            <div className='relative'>
                {/* Until it runs, the main program is a scroll in the middle of the canvas. */}
                {(layer.isScroll || startsToRun) && (
                    <div ref={paperRef} className={cn('absolute', startsToRun && 'opacity-0')} style={{ left: -MAIN_PAPER.side, right: -MAIN_PAPER.side, top: -MAIN_PAPER.end, bottom: -MAIN_PAPER.end }}>
                        <Paper kind='main' />
                    </div>
                )}
                <div ref={bodyRef} className={cn('origin-center', LOOKS[look].className)}>
                    <section
                        ref={sectionRef}
                        aria-label={`${title}, ${isOver ? 'finished' : layer.isScroll ? 'not running yet' : layer.status}`}
                        className={cn(
                            'relative overflow-hidden rounded-2xl border transition-shadow duration-500',
                            layer.isScroll ? 'border-transparent' : 'bg-white',
                            !layer.isScroll && (layer.status === 'running' || layer.status === 'returning' ? 'border-slate-300 shadow-2xl' : 'border-slate-200 shadow-lg'),
                        )}
                        style={{ height: getHeight(hasMemory) }}
                    >
                        <header
                            ref={headerRef}
                            className='flex items-center gap-3 px-4 transition-colors duration-500'
                            style={{ height: CARD.header, ...(layer.isScroll ? { color: PAPERS.main.ink } : { backgroundColor: color.backgroundColor, color: color.textColor }) }}
                        >
                            {/* the seal of the scroll that this card runs a copy of */}
                            {layer.fn && <FunctionSeal mark={layer.fn.mark} className='-mr-1 text-xl' />}
                            <h2 data-title='' className={cn('min-w-0 truncate text-lg font-bold', layer.depth > 0 && 'font-code', layer.isScroll && 'font-serif text-xl')}>
                                {shorten(title, MAX_TITLE_LENGTH)}
                            </h2>
                            <span className='ml-auto shrink-0'>
                                {!layer.isScroll && <Status layer={layer} isOver={isOver} />}
                            </span>
                        </header>
                        {/* As wide as the card with memory: the code keeps its width while the card grows. */}
                        <div className='flex' style={{ width: metrics.cardWidth, padding: CARD.pad, gap: MEMORY.gap, height: height - CARD.header }}>
                            <CodeSheet layer={layer} previous={previous} code={code} metrics={metrics} marks={marks} />
                            {!isNarrow && <div className='shrink-0' style={{ width: metrics.memoryWidth }} />}
                        </div>
                    </section>
                </div>

                {/* Memory stands over the card, as big as the card, so it can stay as it is while the card steps back. */}
                {(hasMemory || hadMemory) && (
                    <div ref={shellRef} className={cn('pointer-events-none absolute inset-0 origin-center', isOver && !isKept && OVER_LOOK)}>
                        {(isKept || wasKept) && (
                            <div
                                ref={glowRef}
                                aria-hidden='true'
                                className='absolute rounded-xl border-4 opacity-0'
                                style={{ ...memoryStyle, borderColor: getKeptColor(keptNumber ?? 0) }}
                            />
                        )}
                        <MemoryPanel
                            ref={memoryRef}
                            layer={layer}
                            previous={previous}
                            isNarrow={isNarrow}
                            width={isNarrow ? metrics.cardWidth - 2 * CARD.pad : metrics.memoryWidth}
                            rows={narrowRows}
                            style={memoryStyle}
                        />
                    </div>
                )}
            </div>

            {/* Seen from far away, the far look comes over the card. */}
            <FarLook
                title={title}
                isMain={layer.depth === 0}
                result={layer.status === 'returning' || isOver ? layer.result : undefined}
                color={color}
                style={{ opacity: `calc((${FAR_LOOK.from} - ${ON_SCREEN}) * ${FAR_LOOK.rise})` }}
            />

            {/* Covers the card while it grows out of the call that made it. */}
            <div data-morph='' aria-hidden='true' className='pointer-events-none absolute inset-0 rounded-2xl bg-amber-300 opacity-0' />
        </div>
    )
})
LayerCard.displayName = 'LayerCard'

export default LayerCard
