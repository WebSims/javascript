import React, { useId } from 'react'
import { cn } from '@/lib/utils'
import { roundTo } from '@/components/stage/geometry'
import { getSigil } from '@/components/stage/sigils'

type SigilProps = {
    // the mark of the function
    mark: string
    // true for a link: the spirit of the function, with its play button
    isSpirit?: boolean
    className?: string
}

const SPIRIT_PAPER = '#f3f5f9'

// The lower end of a spirit waves. What is under it is not drawn.
const HEM = `M -8 -8 H 72 V 55 ${Array.from({ length: 6 }, (_, wave) => `Q ${roundTo(72 - 80 / 12 * (2 * wave + 1))} ${wave % 2 === 0 ? 64 : 47} ${roundTo(72 - 80 / 6 * (wave + 1))} 55`).join(' ')} Z`

// The sigil of a function, or the spirit of it. It is as big as the text around it.
// The spirit is what a name holds: with its play button the scroll it belongs to is run.
const Sigil: React.FC<SigilProps> = ({ mark, isSpirit = false, className }) => {
    const { shape: { body, lines, eyes: [x, y] }, color } = getSigil(mark)
    const id = useId()
    return (
        <svg
            aria-hidden='true'
            viewBox='0 0 64 64'
            {...(isSpirit ? { 'data-spirit': mark } : { 'data-sigil': mark })}
            className={cn('inline-block shrink-0 overflow-visible', isSpirit ? 'h-[1.75em] w-[1.75em]' : 'h-[1.5em] w-[1.5em]', className)}
        >
            {isSpirit ? (
                <>
                    <clipPath id={`${id}hem`}><path d={HEM} /></clipPath>
                    <g clipPath={`url(#${id}hem)`}>
                        <path d={body} style={{ fill: `color-mix(in oklab, ${color} var(--life, 34%), ${SPIRIT_PAPER})`, stroke: `color-mix(in oklab, ${color} 62%, #64748b)` }} strokeWidth={3} strokeLinejoin='round' />
                        <path d={lines} fill='none' stroke='#ffffff' strokeOpacity={0.6} strokeWidth={1.5} strokeLinejoin='round' />
                    </g>
                    {[-6.5, 6.5].map(side => (
                        <rect key={side} x={x + side - 3} y={y - 6.5} width={6} height={13} rx={3} style={{ fill: `color-mix(in oklab, #ffffff var(--awake, 0%), color-mix(in oklab, ${color} 45%, #1e293b))` }} />
                    ))}
                    <g data-play='' className='[transform-box:fill-box] [transform-origin:center]'>
                        <circle cx={55} cy={52} r={16.5} fill='#ffffff' />
                        <circle cx={55} cy={52} r={14} fill={color} />
                        <path d='M 51 45.5 L 62 52 L 51 58.5 Z' fill='#ffffff' stroke='#ffffff' strokeWidth={2} strokeLinejoin='round' />
                    </g>
                </>
            ) : (
                <>
                    <linearGradient id={`${id}light`} x1='0' y1='0' x2='1' y2='1'>
                        <stop offset='0' stopColor={`color-mix(in oklab, ${color} 78%, #ffffff)`} />
                        <stop offset='0.5' stopColor={color} />
                        <stop offset='1' stopColor={`color-mix(in oklab, ${color} 80%, #000000)`} />
                    </linearGradient>
                    <path d={body} fill={`url(#${id}light)`} />
                    <path d={lines} fill='none' stroke='#ffffff' strokeOpacity={0.72} strokeWidth={1.5} strokeLinejoin='round' strokeLinecap='round' />
                </>
            )}
        </svg>
    )
}

export default Sigil
