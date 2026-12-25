import React, { useId } from 'react'
import { cn } from '@/lib/utils'
import { Face, FaceExtra, FaceShape } from '@/components/stage/faces'

// How an object looks, drawn in a square of 64 by 64.

type Drawing = {
    d: string
    // Corners are round: the outline is this thick, in the color of the body.
    round: number
    // the middle between the eyes
    eyes: [number, number]
    // the top of the head, where a hat stands
    top: number
    // how wide the head is at the eyes
    width: number
}

const petals = (count: number, reach: number, size: number) =>
    Array.from({ length: count }, (_, index) => {
        const angle = (index / count) * 2 * Math.PI - Math.PI / 2
        const [x, y] = [32 + reach * Math.cos(angle), 32 + reach * Math.sin(angle)]
        return `M ${(x - size).toFixed(1)} ${y.toFixed(1)} a ${size} ${size} 0 1 1 ${2 * size} 0 a ${size} ${size} 0 1 1 ${-2 * size} 0 Z`
    }).join(' ')

const DRAWINGS: Record<FaceShape, Drawing> = {
    circle: { d: 'M 32 6 A 26 26 0 1 1 32 58 A 26 26 0 1 1 32 6 Z', round: 4, eyes: [34, 29], top: 4, width: 52 },
    triangle: { d: 'M 32 12 L 54 52 L 10 52 Z', round: 14, eyes: [32, 38], top: 5, width: 36 },
    square: { d: 'M 13 13 H 51 V 51 H 13 Z', round: 14, eyes: [34, 29], top: 6, width: 52 },
    flower: { d: `${petals(6, 17, 11)} M 32 14 A 18 18 0 1 1 32 50 A 18 18 0 1 1 32 14 Z`, round: 3, eyes: [32, 31], top: 4, width: 50 },
    drop: { d: 'M 32 7 C 38 19 54 25 54 38 A 22 21 0 0 1 10 38 C 10 25 26 19 32 7 Z', round: 5, eyes: [33, 36], top: 5, width: 46 },
    hexagon: { d: 'M 20 11 H 44 L 56 32 L 44 53 H 20 L 8 32 Z', round: 8, eyes: [32, 29], top: 7, width: 52 },
    dome: { d: 'M 9 52 V 33 A 23 23 0 0 1 55 33 V 52 Z', round: 8, eyes: [33, 31], top: 6, width: 52 },
    diamond: { d: 'M 32 8 L 56 32 L 32 56 L 8 32 Z', round: 9, eyes: [32, 31], top: 4, width: 46 },
    cat: { d: 'M 12 9 L 25 18 H 39 L 52 9 V 36 A 20 19 0 0 1 12 36 Z', round: 8, eyes: [32, 34], top: 14, width: 46 },
    star: { d: 'M 32 8 L 39.5 23.5 L 56.5 25.8 L 44 37.6 L 47.2 54.5 L 32 46.2 L 16.8 54.5 L 20 37.6 L 7.5 25.8 L 24.5 23.5 Z', round: 9, eyes: [32, 32], top: 4, width: 36 },
    heart: { d: 'M 32 54 C 14 42 8 33 8 23 C 8 9 26 7 32 19 C 38 7 56 9 56 23 C 56 33 50 42 32 54 Z', round: 6, eyes: [32, 27], top: 12, width: 50 },
    bunny: { d: 'M 17 5 C 25 5 26 15 26 23 H 38 C 38 15 39 5 47 5 C 53 11 49 22 48 27 A 20 17 0 1 1 16 27 C 15 22 11 11 17 5 Z', round: 5, eyes: [32, 38], top: 21, width: 42 },
    clover: { d: 'M 22 10 H 42 V 22 H 54 V 42 H 42 V 54 H 22 V 42 H 10 V 22 H 22 Z', round: 11, eyes: [32, 31], top: 5, width: 52 },
    bear: { d: `M 5 17 a 9 9 0 1 1 18 0 a 9 9 0 1 1 -18 0 Z M 41 17 a 9 9 0 1 1 18 0 a 9 9 0 1 1 -18 0 Z M 32 12 A 23 23 0 1 1 32 58 A 23 23 0 1 1 32 12 Z`, round: 3, eyes: [32, 33], top: 11, width: 46 },
    frog: { d: 'M 8 18 a 10 10 0 1 1 20 0 a 10 10 0 1 1 -20 0 Z M 36 18 a 10 10 0 1 1 20 0 a 10 10 0 1 1 -20 0 Z M 32 19 C 50 19 59 29 59 39 C 59 51 46 56 32 56 C 18 56 5 51 5 39 C 5 29 14 19 32 19 Z', round: 3, eyes: [32, 18], top: 18, width: 54 },
    crown: { d: 'M 10 14 L 21 25 L 32 9 L 43 25 L 54 14 V 52 H 10 Z', round: 8, eyes: [32, 39], top: 5, width: 50 },
}
// the eyes of a frog sit up in the two bumps, further apart
const EYE_GAP: Partial<Record<FaceShape, number>> = { frog: 14, triangle: 6, star: 6 }

const DARK = '#14161c'

type Paint = { fill: string, line: string, eye: string, extra: string, extraLight: string }

const Extra: React.FC<{ extra: FaceExtra, drawing: Drawing, gap: number, paint: Paint }> = ({ extra, drawing, gap, paint }) => {
    const { eyes: [x, y], top, width } = drawing
    const { extra: dark, extraLight: light } = paint
    switch (extra) {
        case 'glasses':
            return (
                <g>
                    <path d={`M ${32 - width / 2} ${y - 2} H ${32 + width / 2}`} stroke={dark} strokeWidth={4} />
                    <circle cx={x - gap - 2} cy={y} r={8.5} fill={dark} />
                    <circle cx={x + gap + 2} cy={y} r={8.5} fill={dark} />
                    <path d={`M ${x - gap - 5} ${y - 3} l 4 -2 M ${x + gap - 1} ${y - 3} l 4 -2`} stroke={light} strokeWidth={2.5} strokeLinecap='round' />
                </g>
            )
        case 'party-hat':
            return (
                <g>
                    <path d={`M 32 ${top - 17} L 43 ${top + 5} H 21 Z`} fill={light} stroke={dark} strokeWidth={3} strokeLinejoin='round' />
                    <path d={`M 27 ${top - 5} L 39 ${top - 1}`} stroke={dark} strokeWidth={3} />
                    <circle cx={32} cy={top - 18} r={4} fill={dark} />
                </g>
            )
        case 'top-hat':
            return <path d={`M 18 ${top + 4} H 46 M 24 ${top + 2} V ${top - 14} H 40 V ${top + 2} Z`} fill={dark} stroke={dark} strokeWidth={5} strokeLinejoin='round' strokeLinecap='round' />
        case 'bow-tie':
            return <path d='M 32 53 L 20 46 V 60 Z M 32 53 L 44 46 V 60 Z' fill={dark} stroke={dark} strokeWidth={4} strokeLinejoin='round' />
        case 'scarf':
            return (
                <g stroke={dark} strokeLinecap='round' fill='none'>
                    <path d='M 15 49 Q 32 57 49 49' strokeWidth={9} />
                    <path d='M 43 53 V 63' strokeWidth={8} />
                    <path d='M 23 48.5 l -1.5 6 M 33 50 v 6' stroke={light} strokeWidth={2.5} />
                </g>
            )
        case 'headphones':
            return (
                <g>
                    <path d={`M ${32 - width / 2} ${y} C ${32 - width / 2} ${top - 16} ${32 + width / 2} ${top - 16} ${32 + width / 2} ${y}`} fill='none' stroke={dark} strokeWidth={4.5} />
                    <rect x={32 - width / 2 - 5} y={y - 8} width={10} height={18} rx={5} fill={dark} />
                    <rect x={32 + width / 2 - 5} y={y - 8} width={10} height={18} rx={5} fill={dark} />
                </g>
            )
        case 'sprout':
            return (
                <g>
                    <path d={`M 32 ${top + 4} V ${top - 8}`} stroke={dark} strokeWidth={4} strokeLinecap='round' />
                    <path d={`M 32 ${top - 7} C 22 ${top - 5} 17 ${top - 11} 17 ${top - 17} C 27 ${top - 18} 32 ${top - 14} 32 ${top - 7} Z M 32 ${top - 7} C 42 ${top - 5} 47 ${top - 11} 47 ${top - 17} C 37 ${top - 18} 32 ${top - 14} 32 ${top - 7} Z`} fill={dark} />
                </g>
            )
        default:
            return null
    }
}

// How much smaller a character with something on is drawn, so that it fits in the same square.
const DRESSED = 'translate(5 14) scale(0.78)'

// Under a ghost its hem waves. What is under this line, `y` from the top, is not drawn.
const HEM = 50
const toHem = (y: number) => `M -12 -30 H 76 V ${y} ${Array.from({ length: 8 }, (_, wave) => `Q ${70.5 - 11 * wave} ${y + (wave % 2 === 0 ? 11 : -5)} ${65 - 11 * wave} ${y}`).join(' ')} H -12 Z`

const GHOST_PAPER = '#f3f5f9'
const getPaint = (color: string, isGhost: boolean): Paint => isGhost
    ? {
        // a ghost that is pointed at comes to life: as vivid as the object, with the same white eyes
        fill: `color-mix(in oklab, ${color} var(--life, 44%), ${GHOST_PAPER})`,
        line: `color-mix(in oklab, ${color} 55%, #64748b)`,
        eye: `color-mix(in oklab, #ffffff var(--awake, 0%), color-mix(in oklab, ${color} 45%, #334155))`,
        extra: `color-mix(in oklab, ${color} 40%, #64748b)`,
        extraLight: GHOST_PAPER,
    }
    : { fill: color, line: color, eye: '#ffffff', extra: DARK, extraLight: '#ffffff' }

type CharacterProps = {
    face: Face
    // true for a link: the pale ghost of the character
    isGhost?: boolean
    className?: string
}

// An object, or the ghost of it. It is as big as the text around it, unless it is given a size.
const Character: React.FC<CharacterProps> = ({ face, isGhost = false, className }) => {
    const drawing = DRAWINGS[face.shape]
    const paint = getPaint(face.color, isGhost)
    const { d, round, eyes: [x, y] } = drawing
    const id = useId()
    const gap = EYE_GAP[face.shape] ?? 7.5
    return (
        <svg
            aria-hidden='true'
            viewBox='0 0 64 64'
            data-character={isGhost ? 'ghost' : 'object'}
            data-face={`${face.shape} ${face.color} ${face.extra}`}
            className={cn('h-[1.5em] w-[1.5em] shrink-0 overflow-visible', className)}
        >
            <g transform={face.extra === 'none' ? undefined : DRESSED}>
                {isGhost && (
                    <>
                        <clipPath id={`${id}line`}><path d={toHem(HEM + 3.5)} /></clipPath>
                        <clipPath id={`${id}body`}><path d={toHem(HEM)} /></clipPath>
                        <path d={d} fill={paint.line} stroke={paint.line} strokeWidth={round + 7} strokeLinejoin='round' clipPath={`url(#${id}line)`} />
                    </>
                )}
                <path d={d} style={{ fill: paint.fill, stroke: paint.fill }} strokeWidth={round} strokeLinejoin='round' clipPath={isGhost ? `url(#${id}body)` : undefined} />
                {face.extra !== 'glasses' && [-gap, gap].map(side => (
                    <rect key={side} x={x + side - 3} y={y - 7} width={6} height={14} rx={3} style={{ fill: paint.eye }} transform={`rotate(-14 ${x + side} ${y})`} />
                ))}
                <Extra extra={face.extra} drawing={drawing} gap={gap} paint={paint} />
            </g>
        </svg>
    )
}

export default Character
