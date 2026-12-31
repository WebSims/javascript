import React, { useRef } from 'react'
import { Unlink } from 'lucide-react'
import { cn } from '@/lib/utils'
import { ScrollItem } from '@/core/stepViews'
import CodeText from '@/components/code/CodeText'
import { Metrics, Place, Rect, shorten } from '@/components/stage/geometry'
import { EASING, PRESS, TIMING, useFilmParts } from '@/components/stage/motion'
import { ROLL, SCROLL, Script, cutScrollLines, getMainScript, getScrollFont, layoutScrolls } from '@/components/stage/paper'
import Paper from '@/components/stage/Paper'
import Sigil from '@/components/stage/Sigil'
import { getSigil } from '@/components/stage/sigils'
import { KeptBadge } from '@/components/stage/Token'
import { useStageWords } from '@/components/stage/words'

// How much of a scroll is left to see when nothing links to its function any more.
const LOOSE_OPACITY = 0.5

type WrittenProps = {
    code: string
    script: Script
    width: number
    // what stands over the code: the name of the script
    children: React.ReactNode
}

// What is written on a scroll: a name, and under it the code as it was written.
const Written: React.FC<WrittenProps> = ({ code, script, width, children }) => {
    const { lines, more } = cutScrollLines(code, script)
    const font = getScrollFont(code, script, width)
    return (
        <>
            <h4 className='flex items-center gap-2 font-serif text-base font-bold' style={{ height: SCROLL.title }}>{children}</h4>
            <div className='whitespace-pre font-code font-medium' style={{ fontSize: font, lineHeight: `${font * SCROLL.lineRatio}px` }}>
                {lines.map(line => (
                    <div key={line[0]} style={{ height: font * SCROLL.lineRatio }}><CodeText code={code} range={line} /></div>
                ))}
                {more > 0 && <div className='italic opacity-60'>… {more} more lines</div>}
            </div>
        </>
    )
}

const SHEET: React.CSSProperties = { top: ROLL.height / 2, bottom: ROLL.height / 2, paddingLeft: SCROLL.padX, paddingRight: SCROLL.padX }

type MainScrollProps = {
    code: string
    width: number
    height: number
    place: Place
}

// The main program as it was written. It stands there from before the run to its end and never
// changes: what runs is a copy of it, on a card of its own.
export const MainScroll: React.FC<MainScrollProps> = ({ code, width, height, place }) => {
    const words = useStageWords()
    return (
        <section
            data-main-scroll=''
            aria-label={words.mainScroll}
            className='absolute left-0 top-0 origin-top-left'
            style={{ width, height, transform: `translate(${place.x}px, ${place.y}px) scale(${place.scale})` }}
        >
            <Paper kind='main'>
                <div className='absolute inset-x-0 overflow-hidden' style={SHEET}>
                    <Written code={code} script={getMainScript(code)} width={width}>{words.main}</Written>
                </div>
            </Paper>
        </section>
    )
}

type ScrollProps = {
    scroll: ScrollItem
    code: string
    rect: Rect
    // where it stood one step earlier: it moves up when one over it has left
    from?: Rect
    // 'new': it opens in this step. 'gone': it is not there any more, and fades out.
    change?: 'new' | 'gone'
    // the step presses the play button of a link to this function
    isCalled: boolean
    // the step before did: the light goes
    wasCalled: boolean
}

// One function as it was written: a paper with its sigil, its name and its code. No memory.
const Scroll: React.FC<ScrollProps> = ({ scroll, code, rect, from, change, isCalled, wasCalled }) => {
    const glowRef = useRef<HTMLDivElement>(null)
    const rootRef = useRef<HTMLDivElement>(null)
    const paperRef = useRef<HTMLDivElement>(null)
    const sheetRef = useRef<HTMLDivElement>(null)
    const rollRef = useRef<HTMLDivElement>(null)
    const words = useStageWords()
    const { height } = rect

    useFilmParts(film => {
        if (change === 'gone') {
            film.add(paperRef.current, [{ opacity: LOOSE_OPACITY, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(0.9)' }], { duration: TIMING.move, easing: 'ease-in' })
            return
        }
        // The scroll unrolls: its lower roll goes down and lets go of the sheet.
        if (change === 'new') {
            const shut = height - ROLL.height
            const timing = { duration: TIMING.move, easing: EASING.move }
            film.add(paperRef.current, [{ opacity: 0 }, { opacity: 1 }], { duration: 120 })
            film.add(sheetRef.current, [{ clipPath: `inset(0 -20px ${shut}px -20px)` }, { clipPath: 'inset(0 -20px -30px -20px)' }], timing)
            film.add(rollRef.current, [{ transform: `translateY(${-shut}px)` }, { transform: 'translateY(0px)' }], timing)
        }
        // It lights up when the light from the play button gets here.
        if (isCalled) film.add(glowRef.current, [{ opacity: 0 }, { opacity: 0.6 }], { at: PRESS.lands, duration: PRESS.glow, easing: 'ease-out' })
        if (wasCalled && !isCalled) film.add(glowRef.current, [{ opacity: 0.6 }, { opacity: 0 }], { duration: TIMING.morph })
        if (isCalled) {
            film.add(
                sheetRef.current?.querySelector('[data-sigil]'),
                [{ transform: 'scale(1)' }, { transform: 'scale(1.5)', offset: 0.4 }, { transform: 'scale(1)' }],
                { at: PRESS.lands, duration: TIMING.ring, easing: 'ease-in-out' },
            )
        }
        // Nothing links to the function any more: its scroll fades. At the next step it is gone.
        if (scroll.isLoose) {
            film.add(paperRef.current, [{ opacity: 1, filter: 'grayscale(0)' }, { opacity: LOOSE_OPACITY, filter: 'grayscale(1)' }], { at: TIMING.flight, duration: TIMING.morph, easing: 'ease-in' })
        }
        if (from && Math.abs(from.y - rect.y) > 0.5) {
            film.add(rootRef.current, [{ transform: `translate(${from.x}px, ${from.y}px)` }, { transform: `translate(${rect.x}px, ${rect.y}px)` }], { duration: TIMING.move, easing: EASING.move })
        }
    })

    const isGone = change === 'gone'
    const label = scroll.type === 'class' ? words.classScroll : words.functionScroll

    return (
        <div
            ref={rootRef}
            {...(isGone ? { 'aria-hidden': true } : { 'data-scroll': scroll.ref })}
            data-loose={scroll.isLoose || undefined}
            className={cn('absolute left-0 top-0 rounded-sm', isGone && 'pointer-events-none')}
            style={{ width: rect.width, height, transform: `translate(${rect.x}px, ${rect.y}px)` }}
        >
            <div ref={paperRef} className={cn('absolute inset-0', scroll.isLoose && 'grayscale')} style={{ opacity: isGone ? 0 : scroll.isLoose ? LOOSE_OPACITY : undefined }}>
                {(isCalled || wasCalled) && (
                    <div
                        ref={glowRef}
                        aria-hidden='true'
                        className={cn('absolute -inset-2 rounded-lg blur-lg', isCalled ? 'opacity-60' : 'opacity-0')}
                        style={{ backgroundColor: getSigil(scroll.mark).color }}
                    />
                )}
                <Paper kind='function' sheetRef={sheetRef} rollRef={rollRef}>
                    {scroll.more ? (
                        <p className='absolute inset-0 flex items-center justify-center font-code text-xs' data-more-scrolls={scroll.more}>
                            … {scroll.more.toLocaleString('en-US')} more {scroll.more === 1 ? 'function' : 'functions'}
                        </p>
                    ) : (
                        <div className='absolute inset-x-0 overflow-hidden' style={SHEET}>
                            <Written code={code} script={scroll} width={rect.width}>
                                <Sigil mark={scroll.mark} className='text-[1.05rem]' />
                                <span className={cn('min-w-0 truncate', !scroll.name && 'font-normal italic opacity-70')}>
                                    <span className='sr-only'>{label} </span>
                                    {scroll.name ? shorten(scroll.name, 22) : words.noName}
                                </span>
                                {scroll.keeps !== undefined && <KeptBadge kept={scroll.keeps} />}
                            </Written>
                            {scroll.isLoose && (
                                <span className='absolute bottom-1.5 right-2.5 flex items-center gap-1 whitespace-nowrap rounded-full bg-slate-200 px-1.5 py-0.5 font-sans text-[10px] font-semibold text-slate-700'>
                                    <Unlink aria-hidden='true' className='h-3 w-3' />
                                    no link left
                                </span>
                            )}
                        </div>
                    )}
                </Paper>
            </div>
        </div>
    )
}

type ScrollShelfProps = {
    scrolls: ScrollItem[]
    // The scrolls one step earlier, while the change from that step is on the screen.
    previous: ScrollItem[] | null
    code: string
    width: number
    isNarrow: Metrics['isNarrow']
    // the function the step calls
    called: number | undefined
    // and the one the step before called, while the change from that step is on the screen
    calledBefore: number | undefined
    style: React.CSSProperties
}

// The functions of the program stand on the canvas in one column of scrolls beside the main
// program. A variable does not hold a scroll: it holds the spirit of its sigil.
const ScrollShelf: React.FC<ScrollShelfProps> = ({ scrolls, previous, code, width, isNarrow, called, calledBefore, style }) => {
    const words = useStageWords()
    const rects = layoutScrolls(code, scrolls, width, isNarrow)
    const rectsBefore = previous ? layoutScrolls(code, previous, width, isNarrow) : []
    const gone = (previous ?? []).flatMap((scroll, index) => scroll.isLoose && !scrolls.some(item => item.ref === scroll.ref) ? [{ scroll, rect: rectsBefore[index] }] : [])
    return (
        <section aria-label={words.scrolls} data-scrolls='' className='absolute left-0 top-0 origin-top-left' style={{ ...style, width }}>
            {gone.map(({ scroll, rect }) => <Scroll key={`gone-${scroll.ref}`} scroll={scroll} code={code} rect={rect} change='gone' isCalled={false} wasCalled={false} />)}
            {scrolls.map((scroll, index) => {
                const place = previous?.findIndex(item => item.ref === scroll.ref) ?? -1
                // A scroll that was only counted before is not new: ones made later were drawn already.
                const isNew = !!previous && place < 0 && !scroll.more && !previous.some(item => item.ref > scroll.ref)
                return <Scroll key={scroll.ref} scroll={scroll} code={code} rect={rects[index]} from={rectsBefore[place]} change={isNew ? 'new' : undefined} isCalled={scroll.ref === called} wasCalled={scroll.ref === calledBefore} />
            })}
        </section>
    )
}

export default ScrollShelf
