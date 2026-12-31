import React, { useId, useRef } from 'react'
import { cn } from '@/lib/utils'
import { Shown } from '@/core/stepViews'
import { BoxLook, INKS } from '@/components/stage/boxLooks'
import { isGhost } from '@/components/stage/faces'
import { LARGE_LABEL_LENGTH } from '@/components/stage/memoryFit'
import { EASING, useFilmParts } from '@/components/stage/motion'
import Token, { TokenText } from '@/components/stage/Token'
import { CUT_DEPTH, FRONT, OPEN, PAPER, PAPER_LIES, PAPER_MIDDLE, PATHS, SMALL, WIDTH, getPrintFont, isPrinted } from '@/components/stage/tray'

// The box that holds a value: a variable, a property of an object or an item of an array. It is
// a low paper tray, seen from the front and above (see tray.ts), with its name on a paper label
// on the front wall. A plain value is printed on a sheet of paper that lies in it. A link to an
// object is the ghost of that object, and a function is the spirit of its scroll. The box is the
// same whatever it holds. Only a box that is closed for good is another one: steel, with a glass
// lid that slides shut over the value.

// How far the glass lid of an empty const is pushed aside: only its edge shows.
const LID_ASIDE = 'translateX(82%)'
// The lid starts to close this long after the value has landed, in milliseconds.
const LID_WAITS = 140
const LID_TIME = 260

const HEIGHT = OPEN + FRONT

type SheetProps = {
    value: Shown
    // the text of the value, cut to fit
    text: string
    isSmall?: boolean
}

// A sheet of paper with a value printed on it, lying flat. The print lies on the paper: it gets
// smaller toward the far edge like the sheet itself.
const Sheet: React.FC<SheetProps> = ({ value, text, isSmall = false }) => {
    const label = value.type === 'function' ? `ƒ ${text}` : text
    return (
        <span
            data-sheet=''
            className='absolute bottom-0 left-1/2 flex items-center justify-center whitespace-nowrap rounded-[2px] font-code font-bold shadow-[0_3px_4px_rgba(30,18,4,0.5)]'
            style={{
                width: PAPER.width,
                height: PAPER.height,
                marginLeft: -PAPER.width / 2,
                transformOrigin: '50% 100%',
                transform: isSmall ? PAPER_LIES.small : PAPER_LIES.normal,
                background: 'linear-gradient(#ebe6d9, #fffefa 45%, #f6f2e8)',
                color: INKS[value.type],
                fontSize: getPrintFont(label),
                lineHeight: 1,
                // the lower part of the sheet is behind the front wall
                paddingBottom: 7,
            }}
        >
            {label}
        </span>
    )
}

type BoxContentProps = {
    // what the box holds, or null when it is empty
    value: Shown | null
    // the text of the value, cut to fit
    text: string
    isNow: boolean
    // set in the smaller box of a property
    isSmall?: boolean
}

// What lies in the box. Nothing at all when it has no value yet. It is as big as the place where
// a value lands.
export const BoxContent: React.FC<BoxContentProps> = ({ value, text, isNow, isSmall = false }) => {
    const scale = isSmall ? SMALL : 1
    const size = { width: 44 * scale, height: 28 * scale }
    if (!value) return <span className='block' style={size} />
    if (isPrinted(value)) return (
        <span data-holds={value.type === 'function' ? 'reference' : 'value'} className='relative block' style={size}>
            {/* The sheet is laid out from the middle of the front wall's upper edge. */}
            <span className='absolute inset-x-0' style={{ bottom: size.height / 2 - PAPER_MIDDLE * scale }}>
                <Sheet value={value} text={text} isSmall={isSmall} />
            </span>
        </span>
    )
    return (
        <span className='flex items-center justify-center' style={size}>
            <Token
                value={value}
                isNow={isNow}
                data-holds='reference'
                className='block leading-none'
                style={{
                    fontSize: (isGhost(value) ? 25 : 20) * scale,
                    // the play button of a spirit stays above the front wall
                    top: isGhost(value) ? undefined : -3 * scale,
                    filter: 'drop-shadow(0 3px 2px rgba(40, 20, 0, 0.45))',
                }}
            >
                <TokenText value={value} text={text} />
            </Token>
        </span>
    )
}

type LidProps = {
    // whether the box is closed for good: its value is in
    isShut: boolean
    // When it closes in the step on the screen, in milliseconds after the start of the film:
    // the moment its value has landed. null when it does not close in this step.
    shutsAt: number | null
}

// The glass lid of a steel box. It slides over the value.
const GlassLid: React.FC<LidProps & { id: string }> = ({ isShut, shutsAt, id }) => {
    const lidRef = useRef<SVGPathElement>(null)

    useFilmParts(parts => {
        if (shutsAt === null) return
        parts.add(lidRef.current, [{ transform: LID_ASIDE }, { transform: 'translateX(0)' }], { at: shutsAt + LID_WAITS, duration: LID_TIME, easing: EASING.move })
    })

    return (
        <g clipPath={`url(#${id}opening)`}>
            <path ref={lidRef} {...(isShut ? { 'data-shut': '' } : {})} d={PATHS.lid} fill={`url(#${id}glass)`} style={{ transform: isShut ? undefined : LID_ASIDE }} />
        </g>
    )
}

type BoxProps = {
    look: BoxLook
    isSmall?: boolean
    // given for a steel box, which has a glass lid
    lid?: LidProps
    // true while the line is about to put a value in: light falls into the empty box
    isWaiting?: boolean
    // what it holds
    children: React.ReactNode
    label?: React.ReactNode
}

const SVG = { viewBox: `0 0 ${WIDTH} ${HEIGHT}`, 'aria-hidden': true, className: 'pointer-events-none absolute left-0 top-0 h-full w-full overflow-visible' }

// The box: what is behind the value, the value, and the front wall before it.
const Box: React.FC<BoxProps> = ({ look, isSmall = false, lid, isWaiting = false, children, label }) => {
    const id = useId()
    const scale = isSmall ? SMALL : 1
    const fade = (name: string, [from, to]: readonly [string, string]) => (
        <linearGradient id={id + name} x1='0' y1='0' x2='0' y2='1'><stop stopColor={from} /><stop offset='1' stopColor={to} /></linearGradient>
    )
    return (
        <span className='relative block shrink-0' style={{ width: WIDTH * scale, height: HEIGHT * scale }}>
            <span aria-hidden='true' className='absolute bottom-0.5 h-1 rounded-full shadow-[0_3px_6px_1px_rgba(51,34,12,0.38)]' style={{ left: 9 * scale, right: 9 * scale }} />
            <svg {...SVG}>
                <defs>
                    {fade('back', look.back)}
                    {fade('floor', look.floor)}
                    {fade('front', look.front)}
                    <radialGradient id={`${id}light`}><stop stopColor='#fde047' stopOpacity='0.95' /><stop offset='1' stopColor='#fbbf24' stopOpacity='0' /></radialGradient>
                </defs>
                <path d={PATHS.edge} fill={look.edge} />
                <path d={PATHS.back} fill={`url(#${id}back)`} />
                <path d={PATHS.left} fill={look.sides[0]} />
                <path d={PATHS.right} fill={look.sides[1]} />
                <path d={PATHS.floor} fill={`url(#${id}floor)`} />
                {isWaiting && <ellipse data-waiting='' cx={WIDTH / 2} cy={OPEN - 7} rx={WIDTH * 0.42} ry={17} fill={`url(#${id}light)`} />}
            </svg>
            <span className='absolute left-1/2 z-1 -translate-x-1/2' style={{ top: (OPEN - PAPER_MIDDLE - 14) * scale }}>{children}</span>
            <svg {...SVG} className={cn(SVG.className, 'z-2')}>
                {lid && (
                    <>
                        <defs>
                            <clipPath id={`${id}opening`}><path d={PATHS.edge} /></clipPath>
                            <linearGradient id={`${id}glass`} x1='0' y1='0' x2='1' y2='0.35'>
                                <stop stopColor='#e0f2fe' stopOpacity='0.2' /><stop offset='0.16' stopColor='#fff' stopOpacity='0.65' /><stop offset='0.27' stopColor='#f0f9ff' stopOpacity='0.08' /><stop offset='0.72' stopColor='#f0f9ff' stopOpacity='0.08' /><stop offset='1' stopColor='#bae6fd' stopOpacity='0.4' />
                            </linearGradient>
                        </defs>
                        <GlassLid {...lid} id={id} />
                    </>
                )}
                <path d={PATHS.frontEdge} fill={look.edge} />
                <path d={PATHS.front} fill={`url(#${id}front)`} />
            </svg>
            <span className='absolute inset-x-0 bottom-0 z-3 flex items-center justify-center' style={{ top: (OPEN + CUT_DEPTH) * scale }}>{label}</span>
        </span>
    )
}

export default Box

// A piece of see-through tape over an end of the label.
const Tape: React.FC<{ className: string }> = ({ className }) => (
    <span aria-hidden='true' className={cn('absolute inset-y-[3px] w-[9px] bg-[rgba(255,246,218,0.6)]', className)} />
)

type BoxLabelProps = {
    look: React.CSSProperties
    isSmall?: boolean
    // how many letters the name has: a long one is written smaller
    length: number
    children: React.ReactNode
    ref?: React.Ref<HTMLSpanElement>
}

// The name of a box, on a piece of paper on its front.
export const BoxLabel: React.FC<BoxLabelProps> = ({ look, isSmall = false, length, children, ref }) => (
    <span
        ref={ref}
        data-label=''
        className={cn(
            'relative flex items-center gap-1 whitespace-nowrap rounded-[1px] px-1.5 shadow-[0_1px_1px_rgba(60,35,10,0.3)] font-code font-semibold text-slate-800',
            isSmall ? 'leading-[13px]' : 'leading-[15px]',
            length > LARGE_LABEL_LENGTH ? 'text-[10px]' : isSmall ? 'text-[11px]' : 'text-[13px]',
        )}
        style={look}
    >
        <Tape className='-left-[5px]' />
        <Tape className='-right-[5px]' />
        {children}
    </span>
)
