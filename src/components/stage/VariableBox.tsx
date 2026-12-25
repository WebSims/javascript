import React, { useRef } from 'react'
import { Lock, LockOpen } from 'lucide-react'
import { cn } from '@/lib/utils'
import { MemoryCell, Shown, ValueType } from '@/core/stepViews'
import { MEMORY } from '@/components/stage/geometry'
import { EMPTY, Held, fitCell, fitWas, getCaption, isBig, isReference, toShown } from '@/components/stage/memoryFit'
import { EASING, TIMING, useFilmParts, useMemoryLanding, useStageMotion } from '@/components/stage/motion'
import Token, { KeptBadge, TokenText } from '@/components/stage/Token'
import WasValue from '@/components/stage/WasValue'

// One variable: a low box that is open at the top. Its name is a paper label taped to the front.
// What it holds lies inside: a plain value is a solid block, a link to an object is a tag
// on a string, and a function is the seal of its scroll. The box is the same whatever it holds. Only a const has another one: steel,
// with a glass lid that slides shut over its value for good.

type BoxLook = {
    // the edge around the opening
    rim: string
    // inside: the wall at the back, the walls at the sides and the floor
    back: string
    sides: string
    floor: string
    front: string
    // the words printed on the front
    print: string
}

// Thin upright lines, like the ribs of cardboard.
const RIBS = 'repeating-linear-gradient(90deg, rgba(120, 72, 24, 0.09) 0 1px, transparent 1px 4px)'
// The light runs over steel in soft bands.
const SHINE = 'linear-gradient(100deg, transparent 12%, rgba(255, 255, 255, 0.5) 22%, transparent 34%, transparent 62%, rgba(255, 255, 255, 0.35) 70%, transparent 80%)'

const CARDBOARD: BoxLook = {
    rim: '#ecca98',
    back: '#8f6638',
    sides: '#a97c49',
    floor: 'linear-gradient(#a57743, #c39460)',
    front: `${RIBS}, linear-gradient(#dcb47e, #cc9c62)`,
    print: '#5a3714',
}

const STEEL: BoxLook = {
    rim: '#e8edf3',
    back: '#475569',
    sides: '#64748b',
    floor: 'linear-gradient(#64748b, #8593a7)',
    front: `${SHINE}, linear-gradient(#c3ccd7, #93a0b1)`,
    print: '#1e293b',
}

// The opening is seen from the front and a little from above: its far edge is shorter.
const SLANT = 9
const RIM = 2
const WALL = 8
const toOpening = (top: number, side: number, far: number) =>
    `polygon(${far}px ${top}px, calc(100% - ${far}px) ${top}px, calc(100% - ${side}px) 100%, ${side}px 100%)`
const OPENING = toOpening(0, 0, SLANT)
const INSIDE = toOpening(RIM, RIM, SLANT + 1)
const BACK_WALL = `polygon(${SLANT + 1}px ${RIM}px, calc(100% - ${SLANT + 1}px) ${RIM}px, calc(100% - ${SLANT + 5}px) ${RIM + WALL}px, ${SLANT + 5}px ${RIM + WALL}px)`
const FLOOR = toOpening(RIM + WALL, SLANT, SLANT + 5)

// Glass: slanted bands of light at both sides of the value, a faint one over it, and a cool tint.
const GLASS = 'linear-gradient(115deg, transparent 0 27%, rgba(255, 255, 255, 0.45) 27% 35%, transparent 35% 37%, rgba(255, 255, 255, 0.25) 37% 39%, transparent 39% 48%, rgba(255, 255, 255, 0.16) 48% 54%, transparent 54% 68%, rgba(255, 255, 255, 0.35) 68% 71%, transparent 71%), linear-gradient(rgba(224, 242, 254, 0.24), rgba(224, 242, 254, 0.06))'

// How far the glass lid of an empty const is pushed aside: only its edge shows.
const LID_ASIDE = 'translateX(calc(100% - 22px))'
// The lid starts to close this long after the value has landed, in milliseconds.
const LID_WAITS = 140
const LID_TIME = 260

// The side of a block, under its face: a darker shade of the color of its type.
const BLOCK_SIDES: Partial<Record<ValueType, string>> = {
    number: '#0369a1',
    string: '#be123c',
    boolean: '#6d28d9',
    symbol: '#b45309',
}
const PLAIN_SIDE = '#64748b'
// the side of the block this step put here
const NOW_SIDE = '#b45309'

type ContentProps = {
    cell: Held
    // the text of the value, cut to fit
    text: string
    isNow: boolean
}

// The end of a tag: a hole, and the string that goes out through it. The wire to the object
// starts where the string leaves the tag.
const TagEnd: React.FC = () => (
    <span aria-hidden='true' className='absolute right-0 top-1/2 flex -translate-y-1/2 items-center'>
        <span className='h-[9px] w-[9px] rounded-full border-2 border-current bg-white opacity-70' />
        <span className='h-0.5 w-1 bg-current opacity-70' />
    </span>
)

// What lies in the box. Nothing at all when the variable has no value yet.
const Content: React.FC<ContentProps> = ({ cell, text, isNow }) => {
    const value: Shown | null = toShown(cell)
    if (!value) return <span className='block h-6 w-11' />
    const isLink = isReference(value.type)
    // the seal of a function points at its scroll by itself, without a string
    const isTag = isLink && value.mark === undefined
    return (
        <Token
            value={value}
            isNow={isNow}
            data-holds={isLink ? 'reference' : 'value'}
            className={cn('block min-w-9', isBig(value, text) ? 'text-lg' : 'text-sm', 'leading-5', isTag && 'rounded-r-full pr-[1.35em]')}
            style={isLink
                ? { filter: 'drop-shadow(0 1px 1px rgba(40, 20, 0, 0.45))' }
                : { filter: `drop-shadow(0 3px 0 ${isNow ? NOW_SIDE : BLOCK_SIDES[value.type] ?? PLAIN_SIDE}) drop-shadow(0 2px 2px rgba(40, 20, 0, 0.4))` }}
        >
            <TokenText value={value} text={text} />
            {isTag && <TagEnd />}
        </Token>
    )
}

// Amber marks what this step touches, on the label only: the box and what it holds keep their look.
const PLAIN_LABEL = { backgroundColor: 'rgb(255, 253, 245)', boxShadow: '0 0 0 0px rgb(245, 158, 11)' }
const READ_LABEL = { backgroundColor: 'rgb(254, 243, 199)', boxShadow: '0 0 0 2px rgb(245, 158, 11)' }
const CHANGED_LABEL = { backgroundColor: 'rgb(252, 211, 77)', boxShadow: '0 0 0 2px rgb(245, 158, 11)' }
const getLabelLook = (cell: MemoryCell | undefined) => cell?.changed ? CHANGED_LABEL : cell?.read ? READ_LABEL : PLAIN_LABEL

const Tape: React.FC<{ className: string }> = ({ className }) => (
    <span aria-hidden='true' className={cn('absolute top-1/2 h-2.5 w-2.5 -translate-y-1/2 bg-[rgba(246,226,176,0.82)] shadow-[0_0.5px_1px_rgba(60,35,10,0.35)]', className)} />
)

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

const VariableBox: React.FC<VariableBoxProps> = ({ layerId, cell, before, isNew, burstAt, isNarrow, width, wasRoom }) => {
    const boxRef = useRef<HTMLLIElement>(null)
    const labelRef = useRef<HTMLSpanElement>(null)
    const valueRef = useRef<HTMLSpanElement>(null)
    const oldRef = useRef<HTMLSpanElement>(null)
    const keptRef = useRef<HTMLSpanElement>(null)
    const lidRef = useRef<HTMLSpanElement>(null)
    const lockRef = useRef<HTMLSpanElement>(null)
    const openLockRef = useRef<HTMLSpanElement>(null)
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
    // whether the glass lid closes in this step
    const shuts = !!film && isShut && (isNew || before?.type === 'empty')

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
        // The first value of a const is in: the glass slides over it and the lock snaps shut.
        if (shuts) {
            const at = (burstAt ?? 0) + landing + LID_WAITS
            parts.add(lidRef.current, [{ transform: LID_ASIDE }, { transform: 'translateX(0)' }], { at, duration: LID_TIME, easing: EASING.move })
            parts.add(openLockRef.current, [{ opacity: 1 }, { opacity: 0 }], { at: at + LID_TIME * 0.6, duration: 40 })
            parts.add(
                lockRef.current,
                [{ opacity: 0, transform: 'scale(1.6)' }, { opacity: 1, transform: 'scale(1)' }],
                { at: at + LID_TIME * 0.6, duration: LID_TIME * 0.6, easing: EASING.pop },
            )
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
            title={`Every value ${cell.name} has held`}
            className={cn('relative flex min-w-0 cursor-pointer flex-col', isNarrow && 'shrink-0')}
            style={isHidden ? { opacity: HIDDEN_OPACITY } : undefined}
            {...(cell.block ? { 'data-block': cell.block } : {})}
            {...(isHidden ? { 'data-hidden': '' } : {})}
            aria-label={`${cell.name} is ${cell.type === 'empty' ? 'empty' : cell.value}${cell.was ? `, it was ${cell.was.text}` : ''}${cell.block ? `, only inside the ${cell.block}` : ''}${isHidden ? `, hidden for now by the ${cell.name} of the ${cell.hiddenBy}` : ''}${isKept ? ', kept alive for a function' : ''}${cell.locked ? ', locked: made with const' : ''}`}
        >
            <span className='relative flex items-center justify-center px-3.5' style={{ height: MEMORY.boxOpen }}>
                <span aria-hidden='true' className='absolute inset-0' style={{ clipPath: OPENING, background: look.rim }} />
                <span aria-hidden='true' className='absolute inset-0' style={{ clipPath: INSIDE, background: look.sides }} />
                <span aria-hidden='true' className='absolute inset-0' style={{ clipPath: BACK_WALL, background: look.back }} />
                <span aria-hidden='true' className='absolute inset-0' style={{ clipPath: FLOOR, background: look.floor }} />
                <span className='relative flex shrink-0 items-center'>
                    {was && wasText && (
                        <span className={cn('mr-1.5', !isNarrow && 'absolute right-full top-1/2 -translate-y-1/2')}>
                            <WasValue value={was} text={wasText} at={landing} isLeaving={!cell.was} />
                        </span>
                    )}
                    <span
                        data-memory={cell.name}
                        data-scope={cell.scope}
                        // the box the line is about, before its value arrives
                        className={cn('relative z-2 shrink-0 rounded-md', cell.isTarget && !cell.read && !cell.changed && 'outline-2 outline-offset-1 outline-dashed outline-amber-300')}
                    >
                        <span ref={valueRef} className='block'>
                            <Content cell={cell} text={fit.text} isNow={cell.changed && !cell.isMade} />
                        </span>
                        {old && (
                            <span ref={oldRef} aria-hidden='true' className='pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 opacity-0'>
                                <Content cell={old} text={fitCell(cell, old, width).text} isNow={false} />
                            </span>
                        )}
                    </span>
                </span>
                {cell.locked && (
                    <span aria-hidden='true' className='pointer-events-none absolute inset-0 overflow-hidden' style={{ clipPath: INSIDE }}>
                        <span
                            ref={lidRef}
                            {...(isShut ? { 'data-shut': '' } : {})}
                            className='absolute inset-0 border-l-2 border-t border-white/80'
                            style={{ background: GLASS, transform: isShut ? undefined : LID_ASIDE }}
                        />
                    </span>
                )}
            </span>

            <span
                className='relative flex items-center gap-1.5 rounded-b-[3px] border-t px-1.5 shadow-[0_3px_4px_-1px_rgba(30,41,59,0.4)]'
                style={{ height: MEMORY.boxFront, background: look.front, borderColor: look.rim, color: look.print }}
            >
                <span
                    ref={labelRef}
                    data-label=''
                    className='relative mx-1 shrink-0 px-2 font-code text-sm font-semibold leading-[17px] text-slate-800'
                    style={getLabelLook(cell)}
                >
                    <Tape className='-left-1.5' />
                    <Tape className='-right-1.5' />
                    {fit.name}
                </span>
                {/* the part of the code a variable lives in is printed on its box */}
                {caption && <span className='ml-auto min-w-0 truncate text-[9px] font-bold uppercase leading-3 tracking-wide opacity-85'>{caption}</span>}
                {isKept && (
                    <span ref={keptRef} className={cn('flex shrink-0 rounded-sm bg-white/85 p-px', !caption && 'ml-auto')}>
                        <KeptBadge kept={cell.kept as number} className='h-3.5 w-3.5' />
                    </span>
                )}
                {/* made with const: no line can put another value in */}
                {cell.locked && (
                    <span data-locked='' aria-hidden='true' className={cn('relative flex shrink-0', !caption && !isKept && 'ml-auto')}>
                        <span ref={lockRef} className={cn('block', !isShut && 'opacity-0')}><Lock strokeWidth={2.75} className='h-3.5 w-3.5' /></span>
                        <span ref={openLockRef} className={cn('absolute inset-0', isShut && 'opacity-0')}><LockOpen strokeWidth={2.75} className='h-3.5 w-3.5' /></span>
                    </span>
                )}
            </span>
        </li>
    )
}

export default VariableBox
