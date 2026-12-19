import React, { forwardRef } from 'react'
import { Backpack, Circle, Diamond, Heart, Hexagon, LucideIcon, Square, Star, Triangle } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Shown } from '@/core/stepViews'
import { BadgeShape, TYPE_LOOKS, TokenShape, getKeptColor, getObjectBadge } from '@/components/stage/colors'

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
}

// The pointed ends are as deep in every token, however wide it is.
const HEXAGON = 'polygon(0.5em 0, calc(100% - 0.5em) 0, 100% 50%, calc(100% - 0.5em) 100%, 0.5em 100%, 0 50%)'

type TokenTextProps = {
    value: Shown
    text?: string
}

// What stands inside a token: the value's text, with ƒ in front of a function and the badge in
// front of an object or array. A function that keeps memory alive carries that memory's backpack.
export const TokenText: React.FC<TokenTextProps> = ({ value, text = value.text }) => (
    <span className='relative inline-flex items-center gap-[0.35em]'>
        {value.type === 'function' && (
            <span aria-hidden='true' className='self-stretch bg-teal-500 px-[0.4em] font-serif italic text-white'>ƒ</span>
        )}
        {isObjectLink(value) && <ObjectBadge objectRef={value.ref as number} />}
        {text}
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
    const isHexagon = look.shape === 'hexagon'
    const badge = isObjectLink(value) ? getObjectBadge(value.ref as number) : null

    return (
        <span
            ref={ref}
            {...(badge ? { 'data-link': value.ref } : {})}
            {...(value.keeps !== undefined ? { 'data-keeps': value.keeps } : {})}
            {...rest}
            className={cn(
                'relative inline-block overflow-hidden whitespace-nowrap border-2 text-center align-middle font-code font-bold',
                SHAPE_CLASSES[look.shape],
                look.ink,
                !isHexagon && look.fill,
                isNow && !isHexagon ? 'border-amber-500 shadow-[0_0_0_3px_rgba(251,191,36,0.55)]' : look.border,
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
