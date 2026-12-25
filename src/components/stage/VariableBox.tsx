import React, { useRef } from 'react'
import { cn } from '@/lib/utils'
import { MemoryCell } from '@/core/stepViews'
import { MEMORY } from '@/components/stage/geometry'
import { BoxContent, BoxFront, BoxLabel, BoxLock, BoxOpening } from '@/components/stage/Box'
import { CARDBOARD, PLAIN_LABEL, STEEL, getLabelLook } from '@/components/stage/boxLooks'
import { EMPTY, Held, fitCell, fitWas, getCaption, isReference, toShown } from '@/components/stage/memoryFit'
import { EASING, TIMING, useFilmParts, useMemoryLanding, useStageMotion } from '@/components/stage/motion'
import { KeptBadge } from '@/components/stage/Token'
import WasValue from '@/components/stage/WasValue'

// how pale a variable is while another of the same name stands in front of it
const HIDDEN_OPACITY = 0.5

const isSameValue = (a: Held, b: Held) => a.value === b.value && a.type === b.type && a.ref === b.ref

type VariableBoxProps = {
    layerId: number
    cell: MemoryCell
    before: MemoryCell | undefined
    isNew: boolean
    // When it shows up in the burst of variables that its scope makes, in milliseconds.
    // undefined when it is not part of one.
    burstAt: number | undefined
    isNarrow: boolean
    // how wide memory is beside the code: undefined on a narrow screen, where a box is as wide as what it holds
    width: number | undefined
    // the room beside its value for the value it held before, in pixels
    wasRoom: number
}

// One variable, as a box (see Box.tsx). A const has a steel one, locked over its value for good.
const VariableBox: React.FC<VariableBoxProps> = ({ layerId, cell, before, isNew, burstAt, isNarrow, width, wasRoom }) => {
    const boxRef = useRef<HTMLLIElement>(null)
    const labelRef = useRef<HTMLSpanElement>(null)
    const valueRef = useRef<HTMLSpanElement>(null)
    const oldRef = useRef<HTMLSpanElement>(null)
    const keptRef = useRef<HTMLSpanElement>(null)
    const { film } = useStageMotion()
    // A value that flies here takes its place when it lands. Until then the box holds what it held.
    const landing = useMemoryLanding(layerId, cell.name, cell.scope)
    const old = film && landing > 0 ? before ?? EMPTY : null
    const isKept = cell.kept !== undefined
    // The value it held until this step stays beside the new one. One step later it fades away.
    const shown = toShown(cell)
    // On a narrow screen it goes at once: there it takes room the other variables need.
    const was = cell.was ?? (film && !isNarrow ? before?.was : undefined)
    const wasText = was && shown ? fitWas(was, wasRoom) : null
    const caption = getCaption(cell)
    const fit = fitCell(cell, cell, width)
    const isHidden = cell.hiddenBy !== undefined
    const look = cell.locked ? STEEL : CARDBOARD
    const isShut = !!cell.locked && cell.type !== 'empty'
    // the lid of a const closes when its first value is in
    const lid = cell.locked ? { isShut, shutsAt: film && isShut && (isNew || before?.type === 'empty') ? (burstAt ?? 0) + landing : null } : undefined

    useFilmParts(parts => {
        if (isNew && burstAt !== undefined) {
            parts.add(
                boxRef.current,
                [{ opacity: 0, transform: 'translateY(-10px) scale(0.7)' }, { opacity: 1, offset: 0.4 }, { opacity: 1, transform: 'translateY(0) scale(1)' }],
                { at: burstAt, duration: TIMING.burst, easing: EASING.pop },
            )
        } else if (isNew) {
            parts.add(
                boxRef.current,
                [{ opacity: 0, transform: 'translateY(-8px)' }, { opacity: 1, transform: 'translateY(0)' }],
                { duration: TIMING.pop, easing: 'ease-out' },
            )
        }
        // The backpack drops onto a variable when the memory around it ends and it stays.
        if (isKept && (isNew || (before && before.kept === undefined))) {
            parts.add(
                keptRef.current,
                [{ opacity: 0, transform: 'translateY(-10px) scale(0.4)' }, { opacity: 1, transform: 'translateY(0) scale(1)' }],
                { at: TIMING.keep * 0.35, duration: TIMING.pop, easing: EASING.pop },
            )
        }
        // A variable steps back while one of the same name stands in front of it, and comes back after.
        if (before && isHidden !== (before.hiddenBy !== undefined)) {
            parts.add(boxRef.current, [{ opacity: isHidden ? 1 : HIDDEN_OPACITY }, { opacity: isHidden ? HIDDEN_OPACITY : 1 }], { duration: TIMING.pop })
        }
        if (!isNew && !before) return
        // A value that a variable is made with shows up together with it.
        const hasNewValue = (burstAt === undefined || landing > 0) && cell.type !== 'empty' && (!before || !isSameValue(before, cell))
        if (hasNewValue || old) {
            // A value that flew here is as big as a tile in the code when it lands: it grows from
            // that size. One that is just there drops in from above.
            parts.add(
                valueRef.current,
                [{ opacity: 0, transform: landing > 0 ? 'scale(0.75)' : 'translateY(-14px) scale(0.9)' }, { opacity: 1, transform: 'none' }],
                { at: landing, duration: TIMING.pop, easing: 'ease-out' },
            )
        }
        parts.add(oldRef.current, [{ opacity: 1 }, { opacity: 0 }], { at: landing, duration: 60 })
        const label = getLabelLook(cell)
        const labelBefore = isNew || landing > 0 ? PLAIN_LABEL : getLabelLook(before)
        // A label that comes in a burst is lit from the start.
        if (label !== labelBefore && burstAt === undefined) parts.add(labelRef.current, [labelBefore, label], { at: landing, duration: 200 })
    })

    return (
        <li
            ref={boxRef}
            {...(isKept ? { 'data-kept': cell.kept } : {})}
            data-cell={cell.name}
            data-box={cell.locked ? 'steel' : 'cardboard'}
            {...(cell.isTarget ? { 'data-target': '' } : {})}
            className={cn('relative flex min-w-0 flex-col', isNarrow && 'shrink-0')}
            style={isHidden ? { opacity: HIDDEN_OPACITY } : undefined}
            {...(cell.block ? { 'data-block': cell.block } : {})}
            {...(isHidden ? { 'data-hidden': '' } : {})}
            aria-label={`${cell.name} is ${cell.type === 'empty' ? 'empty' : cell.value}${cell.was ? `, it was ${cell.was.text}` : ''}${cell.block ? `, only inside the ${cell.block}` : ''}${isHidden ? `, hidden for now by the ${cell.name} of the ${cell.hiddenBy}` : ''}${isKept ? ', kept alive for a function' : ''}${cell.locked ? ', locked: made with const' : ''}`}
        >
            <BoxOpening look={look} height={MEMORY.boxOpen} lid={lid}>
                {was && wasText && (
                    <span className={cn('mr-1.5', !isNarrow && 'absolute right-full top-1/2 -translate-y-1/2')}>
                        <WasValue value={was} text={wasText} at={landing} isLeaving={!cell.was} />
                    </span>
                )}
                <span
                    data-memory={cell.name}
                    data-scope={cell.scope}
                    // The box the line is about, before its value arrives. A ghost or a seal gets no frame.
                    className={cn('relative z-2 shrink-0 rounded-md', cell.isTarget && !cell.read && !cell.changed && !(shown && isReference(shown.type)) && 'outline-2 outline-offset-1 outline-dashed outline-amber-300')}
                >
                    <span ref={valueRef} className='block'>
                        <BoxContent value={shown} text={fit.text} isNow={cell.changed && !cell.isMade} />
                    </span>
                    {old && (
                        <span ref={oldRef} aria-hidden='true' className='pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 opacity-0'>
                            <BoxContent value={toShown(old)} text={fitCell(cell, old, width).text} isNow={false} />
                        </span>
                    )}
                </span>
            </BoxOpening>

            <BoxFront look={look} height={MEMORY.boxFront}>
                <BoxLabel ref={labelRef} look={getLabelLook(cell)}>{fit.name}</BoxLabel>
                {/* the part of the code a variable lives in is printed on its box */}
                {caption && <span className='ml-auto min-w-0 truncate text-[9px] font-bold uppercase leading-3 tracking-wide opacity-85'>{caption}</span>}
                {isKept && (
                    <span ref={keptRef} className={cn('flex shrink-0 rounded-sm bg-white/85 p-px', !caption && 'ml-auto')}>
                        <KeptBadge kept={cell.kept as number} className='h-3.5 w-3.5' />
                    </span>
                )}
                {/* made with const: no line can put another value in */}
                {lid && <BoxLock {...lid} className={cn(!caption && !isKept && 'ml-auto')} />}
            </BoxFront>
        </li>
    )
}

export default VariableBox
