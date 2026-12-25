import React, { forwardRef } from 'react'
import { Backpack } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Shown } from '@/core/stepViews'
import Character from '@/components/stage/Character'
import { TYPE_LOOKS, TokenShape, getKeptColor, getSealColor } from '@/components/stage/colors'
import { isGhost, useFace } from '@/components/stage/faces'

// A link to an object: the ghost of the object's character.
const ObjectGhost: React.FC<{ objectRef: number }> = ({ objectRef }) => <Character face={useFace(objectRef)} isGhost />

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

const SHAPE_CLASSES: Record<TokenShape, string> = {
    pill: 'rounded-full px-[0.55em]',
    box: 'rounded-[3px] px-[0.4em]',
    hexagon: 'border-0 px-[calc(0.8em+2px)] py-0.5',
    tab: 'rounded-md pl-0 pr-[0.5em]',
    dashed: 'rounded-md border-dashed px-[0.4em]',
    ghost: 'rounded-[0.4em] px-[0.1em]',
    link: 'rounded-md px-[0.4em]',
    seal: 'rounded-full px-[0.1em]',
}

// The pointed ends are as deep in every token, however wide it is.
const HEXAGON = 'polygon(0.5em 0, calc(100% - 0.5em) 0, 100% 50%, calc(100% - 0.5em) 100%, 0.5em 100%, 0 50%)'

type TokenTextProps = {
    value: Shown
    text?: string
}

// What stands inside a token: the value's text. A link to an object is the object's ghost alone.
// A function of the program is its seal alone: the symbol points to its scroll. One that
// JavaScript brings has no scroll, and says ƒ. A function that keeps memory alive carries that
// memory's backpack.
export const TokenText: React.FC<TokenTextProps> = ({ value, text = value.text }) => (
    <span className='relative inline-flex items-center gap-[0.35em]'>
        {value.mark && <FunctionSeal mark={value.mark} />}
        {value.type === 'function' && !value.mark && (
            <span aria-hidden='true' className='self-stretch bg-teal-500 px-[0.4em] font-serif italic text-white'>ƒ</span>
        )}
        {isGhost(value) && <ObjectGhost objectRef={value.ref as number} />}
        {value.mark ? <span className='sr-only'>function {value.mark}</span> : isGhost(value) ? <span className='sr-only'>{value.text}</span> : text}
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
    // A function of the program is only its seal, and a link to an object only its ghost:
    // nothing else is drawn around them.
    const shape = value.mark ? 'seal' : isGhost(value) ? 'ghost' : look.shape
    const isHexagon = shape === 'hexagon'
    const isBare = shape === 'seal' || shape === 'ghost'

    return (
        <span
            ref={ref}
            {...(isBare ? { 'data-link': value.ref } : {})}
            // a ghost and a seal have no edge to color: amber light around their shape marks them
            {...(isBare && isNow ? { 'data-now': '' } : {})}
            {...(value.keeps !== undefined ? { 'data-keeps': value.keeps } : {})}
            {...rest}
            className={cn(
                'relative inline-block whitespace-nowrap border-2 text-center align-middle font-code font-bold',
                // a hat may stand out of a ghost
                shape !== 'ghost' && 'overflow-hidden',
                SHAPE_CLASSES[shape],
                look.ink,
                !isHexagon && !isBare && look.fill,
                isNow && !isHexagon && !isBare ? 'border-amber-500 shadow-[0_0_0_3px_rgba(251,191,36,0.55)]' : isBare ? 'border-transparent' : look.border,
                className,
            )}
            style={style}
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
