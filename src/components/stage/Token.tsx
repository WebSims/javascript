import React, { forwardRef } from 'react'
import { Backpack, Circle, Diamond, Heart, Hexagon, LucideIcon, Square, Star, Triangle } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Shown } from '@/core/stepViews'
import { BadgeShape, TYPE_LOOKS, TokenShape, getKeptColor, getObjectBadge, getSealColor } from '@/components/stage/colors'

const BADGE_ICONS: Record<BadgeShape, LucideIcon> = {
    circle: Circle,
    triangle: Triangle,
    square: Square,
    star: Star,
    diamond: Diamond,
    hexagon: Hexagon,
    heart: Heart,
}

type ObjectBadgeProps = {
    objectRef: number
    className?: string
}

// The badge of one object or array: its own shape in its own color.
export const ObjectBadge: React.FC<ObjectBadgeProps> = ({ objectRef, className }) => {
    const { color, shape } = getObjectBadge(objectRef)
    const Icon = BADGE_ICONS[shape]
    return <Icon aria-hidden='true' className={cn('h-[0.9em] w-[0.9em] shrink-0', className)} fill={color} stroke={color} strokeWidth={2.5} />
}

type FunctionSealProps = {
    mark: string
    className?: string
}

// The seal of one function: its own symbol, pressed in wax. It is on the function's scroll and
// on every value that is this function. It is as big as the text around it.
export const FunctionSeal: React.FC<FunctionSealProps> = ({ mark, className }) => (
    <span
        aria-hidden='true'
        data-seal={mark}
        className={cn('inline-flex h-[1.3em] min-w-[1.3em] shrink-0 items-center justify-center rounded-[48%_52%_50%_50%/52%_48%_52%_48%] px-[0.2em] text-amber-50', className)}
        style={{
            backgroundColor: getSealColor(mark),
            // light from the upper left, a pressed rim, and the thickness of the wax
            backgroundImage: 'radial-gradient(circle at 32% 26%, rgba(255, 255, 255, 0.38), transparent 48%)',
            boxShadow: 'inset 0 0 0 0.09em rgba(255, 255, 255, 0.28), inset 0 -0.1em 0.16em rgba(0, 0, 0, 0.35), 0 0.05em 0.1em rgba(0, 0, 0, 0.35)',
        }}
    >
        <span className='whitespace-nowrap font-serif text-[0.82em] font-bold leading-none tracking-normal'>{mark}</span>
    </span>
)

type KeptBadgeProps = {
    // the number of the kept memory
    kept: number
    className?: string
}

// The backpack of one kept memory: on the variables that live on after their call has ended, and
// on every function that can still use them.
export const KeptBadge: React.FC<KeptBadgeProps> = ({ kept, className }) => (
    <Backpack aria-hidden='true' className={cn('h-[0.95em] w-[0.95em] shrink-0', className)} color={getKeptColor(kept)} strokeWidth={2.5} />
)

const isObjectLink = (value: Shown) => (value.type === 'object' || value.type === 'array' || value.type === 'promise') && value.ref !== undefined

const SHAPE_CLASSES: Record<TokenShape, string> = {
    pill: 'rounded-full px-[0.55em]',
    box: 'rounded-[3px] px-[0.4em]',
    hexagon: 'border-0 px-[calc(0.8em+2px)] py-0.5',
    tab: 'rounded-md pl-0 pr-[0.5em]',
    dashed: 'rounded-md border-dashed px-[0.4em]',
    link: 'rounded-md px-[0.4em]',
    seal: 'rounded-full px-[0.1em]',
}

// The pointed ends are as deep in every token, however wide it is.
const HEXAGON = 'polygon(0.5em 0, calc(100% - 0.5em) 0, 100% 50%, calc(100% - 0.5em) 100%, 0.5em 100%, 0 50%)'

type TokenTextProps = {
    value: Shown
    text?: string
}

// What stands inside a token: the value's text, with the badge in front of an object or array.
// A function of the program is its seal alone: the symbol points to its scroll. One that
// JavaScript brings has no scroll, and says ƒ. A function that keeps memory alive carries that
// memory's backpack.
export const TokenText: React.FC<TokenTextProps> = ({ value, text = value.text }) => (
    <span className='relative inline-flex items-center gap-[0.35em]'>
        {value.mark && <FunctionSeal mark={value.mark} />}
        {value.type === 'function' && !value.mark && (
            <span aria-hidden='true' className='self-stretch bg-teal-500 px-[0.4em] font-serif italic text-white'>ƒ</span>
        )}
        {isObjectLink(value) && <ObjectBadge objectRef={value.ref as number} />}
        {value.mark ? <span className='sr-only'>function {value.mark}</span> : text}
        {value.type === 'function' && value.keeps !== undefined && <KeptBadge kept={value.keeps} />}
    </span>
)

type TokenProps = React.HTMLAttributes<HTMLSpanElement> & {
    value: Shown
    // true for the value this step just made or changed
    isNow?: boolean
}

// A value, drawn by its type: the same shape and color in the code, in memory, inside objects
// and in the air. Without children it shows the value's text. Children must be positioned
// (`relative` or `absolute`), so they stand in front of the shape.
const Token = forwardRef<HTMLSpanElement, TokenProps>(({ value, isNow = false, className, style, children, ...rest }, ref) => {
    const look = TYPE_LOOKS[value.type]
    // a function of the program is only its seal: nothing else is drawn around it
    const shape = value.mark ? 'seal' : look.shape
    const isHexagon = shape === 'hexagon'
    const badge = isObjectLink(value) ? getObjectBadge(value.ref as number) : null

    return (
        <span
            ref={ref}
            {...(badge || value.mark ? { 'data-link': value.ref } : {})}
            {...(value.keeps !== undefined ? { 'data-keeps': value.keeps } : {})}
            {...rest}
            className={cn(
                'relative inline-block overflow-hidden whitespace-nowrap border-2 text-center align-middle font-code font-bold',
                SHAPE_CLASSES[shape],
                look.ink,
                !isHexagon && !value.mark && look.fill,
                isNow && !isHexagon ? 'border-amber-500 shadow-[0_0_0_3px_rgba(251,191,36,0.55)]' : value.mark ? 'border-transparent' : look.border,
                className,
            )}
            style={{ ...(badge && !isNow ? { borderColor: badge.color } : {}), ...style }}
        >
            {isHexagon && (
                <>
                    <span aria-hidden='true' className={cn('absolute inset-0', isNow ? 'bg-amber-500' : look.edge)} style={{ clipPath: HEXAGON }} />
                    <span aria-hidden='true' className={cn('absolute inset-0.5', look.fill)} style={{ clipPath: HEXAGON }} />
                </>
            )}
            {children ?? <TokenText value={value} />}
        </span>
    )
})

Token.displayName = 'Token'

export default Token
