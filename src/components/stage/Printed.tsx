import React, { useId, useRef, useState } from 'react'
import { cn } from '@/lib/utils'
import { clamp } from '@/components/stage/geometry'
import { EASING, useFilmParts } from '@/components/stage/motion'
import { PRINTER, countFedRows, countShownRows, getPaperHeight, getPaperRows } from '@/components/stage/printer'

// How long the paper takes for one line, and for all lines of a step, in milliseconds.
const FEED = { row: 150, least: 260, most: 760 }
// how long the printer takes to come up the first time
const RISE = 240

// The upper end of the paper: torn off, or, when older lines are above it, fading out.
const TORN = 'conic-gradient(from 135deg at top, transparent, black 1deg 89deg, transparent 90deg) top / 10px 5px repeat-x, linear-gradient(black 0 0) bottom / 100% calc(100% - 4.5px) no-repeat'
const FADED = 'linear-gradient(transparent, black 28px)'

type PrintedProps = {
    // everything the program has printed so far, oldest first
    lines: string[]
    // the same one step earlier, while the change from that step is on the screen
    before: string[] | null
    isNarrow: boolean
    // on a narrow screen: no buttons stand beside it, so the paper can be as wide as the canvas
    isAlone?: boolean
}

// What the program printed: a strip of paper that comes out of a printer in the corner of the
// canvas, line by line, the newest line last. Only its last lines stand out. Pointing at the
// paper, or a tap, pulls the rest of it out.
const Printed: React.FC<PrintedProps> = ({ lines, before, isNarrow, isAlone = false }) => {
    const [isOpen, setIsOpen] = useState(false)
    const printerRef = useRef<HTMLButtonElement>(null)
    const paperRef = useRef<HTMLSpanElement>(null)
    const paperId = useId()

    useFilmParts(film => {
        const fed = before ? countFedRows(lines, before) : 0
        if (!before || fed === 0) return
        const isFirst = before.length === 0
        if (isFirst) film.add(printerRef.current, [{ transform: 'translateY(100%)' }, { transform: 'translateY(0)' }], { duration: RISE, easing: EASING.move })
        // A new line pushes the paper up. The first line brings the torn end of the paper with it.
        const way = fed * PRINTER.row + (isFirst ? PRINTER.padTop + PRINTER.padBottom : 0)
        film.add(
            paperRef.current,
            [{ transform: `translateY(${way}px)` }, { transform: 'translateY(0)' }],
            { at: isFirst ? RISE : 0, duration: clamp(fed * FEED.row, FEED.least, FEED.most) },
        )
    })

    if (lines.length === 0) return null

    const { rows, earlier } = getPaperRows(lines)
    const shownRows = countShownRows(lines, isNarrow)
    // One line alone is too low to fade: its paper is torn off there.
    const isCut = !isOpen && !isNarrow && rows.length > shownRows

    // The mouse opens the paper by pointing at it: a click is for a finger or the keyboard.
    const handleClick = (event: React.MouseEvent) => {
        if ((event.nativeEvent as PointerEvent).pointerType !== 'mouse') setIsOpen(!isOpen)
    }
    const handleHover = (isOver: boolean) => (event: React.PointerEvent) => {
        if (event.pointerType === 'mouse') setIsOpen(isOver)
    }

    return (
        <button
            ref={printerRef}
            type='button'
            data-printed=''
            data-no-drag=''
            aria-label='What the program printed'
            aria-describedby={paperId}
            aria-expanded={isOpen}
            onClick={handleClick}
            onPointerEnter={handleHover(true)}
            onPointerLeave={handleHover(false)}
            className={cn(
                'absolute bottom-0 left-3 flex cursor-default touch-manipulation flex-col justify-end text-left focus-visible:outline-2 focus-visible:outline-blue-600',
                // On a narrow screen the buttons stand at the bottom right (see StageControls):
                // the paper ends beside them, and covers them only while it is pulled out.
                isNarrow ? (isOpen ? 'right-3 z-10' : isAlone ? 'right-3' : 'right-52 sm:right-3') : 'min-w-52 max-w-[min(60%,34rem)]',
            )}
        >
            <span
                className='mx-3 flex flex-col justify-end overflow-hidden transition-[max-height] duration-250 ease-out motion-reduce:transition-none'
                style={{ maxHeight: isOpen ? '26rem' : getPaperHeight(shownRows), mask: isCut ? FADED : undefined }}
            >
                <span ref={paperRef} className='block drop-shadow-[0_0_3px_rgba(15,23,42,0.28)]'>
                    <span
                        id={paperId}
                        className='block bg-[linear-gradient(90deg,#efe9da,#fffdf6_6%,#fffdf6_94%,#efe9da)] px-4 font-code text-[13px]'
                        style={{ paddingTop: PRINTER.padTop, paddingBottom: PRINTER.padBottom, lineHeight: `${PRINTER.row}px`, mask: isCut ? undefined : TORN }}
                    >
                        {earlier > 0 && <span className='block text-slate-400'>… {earlier.toLocaleString('en-US')} before</span>}
                        {rows.map(row => (
                            <span
                                key={row.key}
                                className={cn('block', isOpen ? 'whitespace-pre-wrap wrap-anywhere' : 'truncate whitespace-pre', row.isNewest ? 'text-slate-900' : 'text-slate-500')}
                                style={{ minHeight: PRINTER.row }}
                            >
                                {row.text}
                            </span>
                        ))}
                    </span>
                </span>
            </span>
            {/* The machine: a dark body with a slot the paper comes out of, and a small light. */}
            <span
                aria-hidden='true'
                className='relative block w-full rounded-t-md bg-linear-to-b from-slate-600 to-slate-800 shadow-[0_-2px_8px_-2px_rgba(15,23,42,0.45)] before:absolute before:inset-x-2 before:top-0 before:h-[3px] before:rounded-full before:bg-slate-950'
                style={{ height: PRINTER.body }}
            >
                <span className='absolute bottom-1 right-2.5 size-1.5 rounded-full bg-emerald-400' />
            </span>
        </button>
    )
}

export default Printed
