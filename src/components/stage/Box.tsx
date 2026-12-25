import React, { useRef } from 'react'
import { Lock, LockOpen } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Shown, ValueType } from '@/core/stepViews'
import { BoxLook } from '@/components/stage/boxLooks'
import { isGhost } from '@/components/stage/faces'
import { isBig, isReference } from '@/components/stage/memoryFit'
import { EASING, useFilmParts } from '@/components/stage/motion'
import Token, { TokenText } from '@/components/stage/Token'

// The parts of the low, open box that holds a value: a variable, a property of an object or an
// item of an array. It has a name on a paper label taped to its front. What it holds lies
// inside: a plain value is a solid block, a link to an object is the ghost of that object, and
// a function is the seal of its scroll. The box is the same whatever it holds. Only a box that is
// closed for good is another one: steel, with a glass lid that slides shut over the value.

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

const Tape: React.FC<{ className: string }> = ({ className }) => (
    <span aria-hidden='true' className={cn('absolute top-1/2 h-2.5 w-2.5 -translate-y-1/2 bg-[rgba(246,226,176,0.82)] shadow-[0_0.5px_1px_rgba(60,35,10,0.35)]', className)} />
)

type BoxContentProps = {
    // what the box holds, or null when it is empty
    value: Shown | null
    // the text of the value, cut to fit
    text: string
    isNow: boolean
    // set in the smaller box of a property
    isSmall?: boolean
}

// The end of a tag, for a function that JavaScript brings: a hole, and the string that goes out
// through it.
const TagEnd: React.FC = () => (
    <span aria-hidden='true' className='absolute right-0 top-1/2 flex -translate-y-1/2 items-center'>
        <span className='h-[9px] w-[9px] rounded-full border-2 border-current bg-white opacity-70' />
        <span className='h-0.5 w-1 bg-current opacity-70' />
    </span>
)

// What lies in the box. Nothing at all when it has no value yet.
export const BoxContent: React.FC<BoxContentProps> = ({ value, text, isNow, isSmall = false }) => {
    if (!value) return <span className={cn('block', isSmall ? 'h-5 w-9' : 'h-6 w-11')} />
    const big = isBig(value, text)
    const isLink = isReference(value.type)
    // a seal and a ghost say by themselves what they lead to, without a string
    const isTag = isLink && value.mark === undefined && !isGhost(value)
    return (
        <Token
            value={value}
            isNow={isNow}
            data-holds={isLink ? 'reference' : 'value'}
            className={cn('block', isSmall ? cn('min-w-8', big ? 'text-sm' : 'text-xs', 'leading-4') : cn('min-w-9', isGhost(value) ? 'text-base' : big ? 'text-lg' : 'text-sm', 'leading-5'), isTag && 'rounded-r-full pr-[1.35em]')}
            style={isLink
                ? { filter: 'drop-shadow(0 1px 1px rgba(40, 20, 0, 0.45))' }
                : { filter: `drop-shadow(0 3px 0 ${isNow ? NOW_SIDE : BLOCK_SIDES[value.type] ?? PLAIN_SIDE}) drop-shadow(0 2px 2px rgba(40, 20, 0, 0.4))` }}
        >
            <TokenText value={value} text={text} />
            {isTag && <TagEnd />}
        </Token>
    )
}

type LockedProps = {
    // whether the box is closed for good: its value is in
    isShut: boolean
    // When it closes in the step on the screen, in milliseconds after the start of the film:
    // the moment its value has landed. null when it does not close in this step.
    shutsAt: number | null
}

// The glass lid of a steel box, seen in its opening. It slides over the value.
const GlassLid: React.FC<LockedProps> = ({ isShut, shutsAt }) => {
    const lidRef = useRef<HTMLSpanElement>(null)

    useFilmParts(parts => {
        if (shutsAt === null) return
        parts.add(lidRef.current, [{ transform: LID_ASIDE }, { transform: 'translateX(0)' }], { at: shutsAt + LID_WAITS, duration: LID_TIME, easing: EASING.move })
    })

    return (
        <span aria-hidden='true' className='pointer-events-none absolute inset-0 overflow-hidden' style={{ clipPath: INSIDE }}>
            <span
                ref={lidRef}
                {...(isShut ? { 'data-shut': '' } : {})}
                className='absolute inset-0 border-l-2 border-t border-white/80'
                style={{ background: GLASS, transform: isShut ? undefined : LID_ASIDE }}
            />
        </span>
    )
}

// The lock on the front of a steel box: open until the lid is shut, then it snaps.
export const BoxLock: React.FC<LockedProps & { className?: string }> = ({ isShut, shutsAt, className }) => {
    const lockRef = useRef<HTMLSpanElement>(null)
    const openRef = useRef<HTMLSpanElement>(null)

    useFilmParts(parts => {
        if (shutsAt === null) return
        const at = shutsAt + LID_WAITS + LID_TIME * 0.6
        parts.add(openRef.current, [{ opacity: 1 }, { opacity: 0 }], { at, duration: 40 })
        parts.add(
            lockRef.current,
            [{ opacity: 0, transform: 'scale(1.6)' }, { opacity: 1, transform: 'scale(1)' }],
            { at, duration: LID_TIME * 0.6, easing: EASING.pop },
        )
    })

    return (
        <span data-locked='' aria-hidden='true' className={cn('relative flex shrink-0', className)}>
            <span ref={lockRef} className={cn('block', !isShut && 'opacity-0')}><Lock strokeWidth={2.75} className='h-3.5 w-3.5' /></span>
            <span ref={openRef} className={cn('absolute inset-0', isShut && 'opacity-0')}><LockOpen strokeWidth={2.75} className='h-3.5 w-3.5' /></span>
        </span>
    )
}

type BoxOpeningProps = {
    look: BoxLook
    height: number
    // given for a steel box, which has a glass lid
    lid?: LockedProps
    children: React.ReactNode
}

// The part of a box you look into, with what it holds in the middle.
export const BoxOpening: React.FC<BoxOpeningProps> = ({ look, height, lid, children }) => (
    <span className='relative flex items-center justify-center px-3.5' style={{ height }}>
        <span aria-hidden='true' className='absolute inset-0' style={{ clipPath: OPENING, background: look.rim }} />
        <span aria-hidden='true' className='absolute inset-0' style={{ clipPath: INSIDE, background: look.sides }} />
        <span aria-hidden='true' className='absolute inset-0' style={{ clipPath: BACK_WALL, background: look.back }} />
        <span aria-hidden='true' className='absolute inset-0' style={{ clipPath: FLOOR, background: look.floor }} />
        <span className='relative flex shrink-0 items-center'>{children}</span>
        {lid && <GlassLid {...lid} />}
    </span>
)

type BoxFrontProps = {
    look: BoxLook
    height: number
    children: React.ReactNode
}

// The front of a box, with its label.
export const BoxFront: React.FC<BoxFrontProps> = ({ look, height, children }) => (
    <span
        className='relative flex items-center gap-1.5 rounded-b-[3px] border-t px-1.5 shadow-[0_3px_4px_-1px_rgba(30,41,59,0.4)]'
        style={{ height, background: look.front, borderColor: look.rim, color: look.print }}
    >
        {children}
    </span>
)

type BoxLabelProps = {
    look: React.CSSProperties
    isSmall?: boolean
    children: React.ReactNode
    ref?: React.Ref<HTMLSpanElement>
}

// The name of a box, on paper that is taped to its front.
export const BoxLabel: React.FC<BoxLabelProps> = ({ look, isSmall = false, children, ref }) => (
    <span
        ref={ref}
        data-label=''
        className={cn('relative mx-1 flex shrink-0 items-center gap-1 px-2 font-code font-semibold text-slate-800', isSmall ? 'text-xs leading-[14px]' : 'text-sm leading-[17px]')}
        style={look}
    >
        <Tape className='-left-1.5' />
        <Tape className='-right-1.5' />
        {children}
    </span>
)
