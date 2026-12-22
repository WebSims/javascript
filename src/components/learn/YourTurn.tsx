import React, { useEffect, useId, useRef, useState } from 'react'
import { CircleCheckIcon, KeyboardIcon, LayoutGridIcon, LightbulbIcon, RotateCcwIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import RichText from '@/components/learn/RichText'
import { playSound } from '@/components/learn/sounds'
import { SLOT, TryState, buildCode } from '@/lessons/beats'
import { Lesson } from '@/lessons/types'

type YourTurnProps = {
    lesson: Lesson
    // the code that runs now
    draft: string
    tryState: TryState
    isCompact: boolean
    onChange: (code: string) => void
}

const LINK = 'inline-flex items-center gap-1.5 rounded-sm text-xs text-slate-500 underline underline-offset-2 outline-none hover:text-slate-800 focus-visible:ring-2 focus-visible:ring-blue-300'
const CHECK = 'h-11 w-full rounded-xl bg-blue-700 text-base font-semibold text-white hover:bg-blue-800 focus-visible:ring-2 focus-visible:ring-blue-300 focus-visible:ring-offset-2'

// The tiles that make the given texts, each tile used once: the first free one with each text.
const findTiles = (texts: string[], tiles: string[]) => {
    const found: number[] = []
    texts.forEach(text => {
        const tile = tiles.findIndex((item, index) => item === text && !found.includes(index))
        if (tile >= 0) found.push(tile)
    })
    return found
}

// The learner finishes the lesson's code to reach a goal. They build the missing piece from
// tiles, so a phone needs no keyboard, or they type the code themselves. Either way the engine
// runs it and says whether the goal is reached, and the canvas shows the new run.
const YourTurn: React.FC<YourTurnProps> = ({ lesson, draft, tryState, isCompact, onChange }) => {
    const editorId = useId()
    const tilesRef = useRef<HTMLDivElement>(null)
    const statusRef = useRef<HTMLDivElement>(null)
    const { challenge } = lesson
    const [mode, setMode] = useState<'tiles' | 'type'>('tiles')
    const [help, setHelp] = useState<'none' | 'hint'>('none')
    // the tiles in the gap, in order, by their place in `challenge.tiles`
    const [placed, setPlaced] = useState<number[]>([])
    const built = buildCode(challenge, placed.map(tile => challenge.tiles[tile]))
    // In tile mode the verdict is about what is in the gap right now, once it was checked.
    const isChecked = mode === 'type' || (placed.length > 0 && draft === built)
    const status = isChecked ? tryState.status : 'building'
    const isReached = status === 'reached'

    // A check that did not reach the goal is heard. (Reaching it is heard too: the lesson says so.)
    useEffect(() => {
        if (mode === 'tiles' && (status === 'not-yet' || status === 'broken')) playSound('wrong')
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [status])

    // On a low card the pieces may be below what shows: they are brought into view, with the gap
    // right above them. (Their margin keeps them clear of the button that stays at the bottom.)
    useEffect(() => {
        if (isCompact) tilesRef.current?.scrollIntoView({ block: 'nearest' })
    }, [isCompact, mode])

    // What a check says may be below what shows, too.
    useEffect(() => {
        if (isCompact && status !== 'building') statusRef.current?.scrollIntoView({ block: 'nearest' })
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [status])

    const handlePlace = (tile: number) => setPlaced(now => now.includes(tile) ? now : [...now, tile])
    const handleRemove = (tile: number) => setPlaced(now => now.filter(item => item !== tile))
    const handleCheck = () => onChange(built)
    const handleShowAnswer = () => {
        const answer = findTiles(challenge.answer, challenge.tiles)
        setPlaced(answer)
        setMode('tiles')
        onChange(buildCode(challenge, challenge.answer))
    }
    const handleUndo = () => {
        setPlaced([])
        onChange(lesson.code)
    }
    const handleType = (event: React.ChangeEvent<HTMLTextAreaElement>) => onChange(event.target.value)

    // A low card shows three lines only, the gap among them: the whole code is on the canvas.
    const lines = challenge.template.replace(/\n$/, '').split('\n')
    const slotLine = lines.findIndex(line => line.includes(SLOT))
    const from = isCompact ? Math.max(0, slotLine - (slotLine + 1 < lines.length ? 1 : 2)) : 0
    const to = isCompact ? Math.min(lines.length, slotLine + 2) : lines.length
    const [before, after] = lines.slice(from, to).join('\n').split(SLOT)
    const more = <span aria-label='More code is here' className='block leading-3 text-slate-500'>⋯</span>
    const rows = Math.max(4, draft.split('\n').length)

    return (
        <div>
            {/* On a low card the row above, with the way back to the lesson, says where the learner is. */}
            <h2 className={cn('text-xs font-semibold uppercase tracking-wide text-amber-700', isCompact && 'sr-only')}>Your turn</h2>
            <p className='mt-1 text-sm font-medium leading-relaxed text-slate-900'><RichText text={challenge.task} /></p>

            {mode === 'tiles' ? (
                <>
                    <pre
                        className={cn(
                            'overflow-x-auto whitespace-pre rounded-xl border-2 bg-slate-900 font-code text-slate-50 [font-variant-ligatures:none]',
                            isCompact ? 'mt-2 px-3 py-2 text-[13px] leading-7' : 'mt-3 p-3 text-sm leading-8',
                            isReached ? 'border-emerald-500' : status === 'broken' || status === 'not-yet' ? 'border-rose-400' : 'border-slate-700',
                        )}
                    >
                        {from > 0 && more}
                        {before}
                        <span role='group' aria-label='Your piece of the code' className={cn('inline-flex min-h-7 items-center gap-1 rounded-lg border-2 border-dashed px-1 align-middle', placed.length > 0 ? 'border-amber-300/70 bg-amber-300/10' : 'min-w-14 border-slate-500 bg-slate-800')}>
                            {placed.map(tile => (
                                <button
                                    key={tile}
                                    type='button'
                                    onClick={() => handleRemove(tile)}
                                    aria-label={`Take ${challenge.tiles[tile]} out`}
                                    className='animate-in zoom-in-50 rounded-md bg-amber-300 px-1.5 text-sm font-semibold leading-6 text-slate-950 outline-none duration-200 hover:bg-amber-200 focus-visible:ring-2 focus-visible:ring-white'
                                >
                                    {challenge.tiles[tile]}
                                </button>
                            ))}
                        </span>
                        {after}
                        {to < lines.length && more}
                    </pre>

                    <div ref={tilesRef} role='group' aria-label='Pieces to build with' className='mt-2.5 flex scroll-mb-16 flex-wrap gap-2'>
                        {challenge.tiles.map((tile, index) => {
                            const isUsed = placed.includes(index)
                            return (
                                <button
                                    key={index}
                                    type='button'
                                    disabled={isUsed}
                                    onClick={() => handlePlace(index)}
                                    className={cn(
                                        'h-11 min-w-11 rounded-xl border-2 border-b-4 border-slate-200 bg-white px-3 font-code text-sm font-semibold text-slate-900 outline-none transition-all focus-visible:ring-2 focus-visible:ring-blue-300',
                                        isUsed ? 'border-b-2 bg-slate-100 text-transparent' : 'hover:border-blue-300 hover:bg-blue-50 active:translate-y-0.5 active:border-b-2',
                                    )}
                                >
                                    {tile}
                                </button>
                            )
                        })}
                    </div>
                </>
            ) : (
                <>
                    <label htmlFor={editorId} className='sr-only'>The code of this lesson. Change it here.</label>
                    <textarea
                        id={editorId}
                        value={draft}
                        onChange={handleType}
                        rows={rows}
                        spellCheck={false}
                        autoCapitalize='off'
                        autoCorrect='off'
                        autoComplete='off'
                        wrap='off'
                        className={cn(
                            'mt-3 block w-full resize-none overflow-x-auto rounded-xl border-2 bg-slate-900 p-3 font-code text-sm leading-6 text-slate-50 caret-amber-300 outline-none [font-variant-ligatures:none]',
                            isReached ? 'border-emerald-500' : status === 'broken' ? 'border-rose-400' : 'border-slate-700 focus:border-blue-500',
                        )}
                    />
                </>
            )}

            <div ref={statusRef} role='status' className={cn('mt-2 scroll-mb-16 text-sm leading-relaxed', !isCompact && 'min-h-10')}>
                {status === 'building' && !isCompact && <span className='text-slate-500'>Tap the pieces to fill the gap. Then check.</span>}
                {status === 'checking' && <span className='flex items-center gap-2 text-slate-500'><Spinner />Running your code…</span>}
                {status === 'broken' && tryState.status === 'broken' && <span className='text-rose-700'>{tryState.message}</span>}
                {status === 'not-yet' && tryState.status === 'not-yet' && (
                    <span className='text-slate-700'>
                        <RichText text={tryState.value === undefined
                            ? `Not there yet. There is no \`${challenge.goal.variable}\` with a value at the end.`
                            : `Not there yet. Right now \`${challenge.goal.variable}\` ends as \`${tryState.value}\`.`}
                        />
                    </span>
                )}
                {isReached && (
                    <span className='flex items-start gap-2 font-medium text-emerald-700'>
                        <CircleCheckIcon aria-hidden='true' className='mt-0.5 size-4 shrink-0' />
                        <RichText text={`You did it! \`${challenge.goal.variable}\` ends as \`${challenge.goal.equals}\`. Press play to watch your own program run.`} />
                    </span>
                )}
            </div>

            {/* The button stays in sight when the code is longer than the panel. */}
            {mode === 'tiles' && !isReached && (
                <div className={cn('sticky z-10 -mx-1 bg-white px-1 pt-2', isCompact ? '-bottom-2 pb-2' : 'bottom-0 pb-1')}>
                    <Button onClick={handleCheck} disabled={placed.length === 0 || status === 'checking'} className={cn(CHECK, 'disabled:bg-slate-200 disabled:text-slate-500 disabled:opacity-100')}>Check</Button>
                </div>
            )}

            {help === 'hint' && !isReached && (
                <p className='mt-2 rounded-xl bg-amber-50 px-3 py-2 text-sm leading-relaxed text-slate-800'>
                    <RichText text={challenge.hint} />
                </p>
            )}

            <div className='mt-2.5 flex flex-wrap gap-x-4 gap-y-1'>
                {help === 'none' && !isReached && (
                    <button type='button' onClick={() => setHelp('hint')} className={LINK}>
                        <LightbulbIcon aria-hidden='true' className='size-3.5' />
                        Give me a hint
                    </button>
                )}
                {help === 'hint' && !isReached && <button type='button' onClick={handleShowAnswer} className={LINK}>Show me an answer</button>}
                {(placed.length > 0 || draft !== lesson.code) && (
                    <button type='button' onClick={handleUndo} className={LINK}>
                        <RotateCcwIcon aria-hidden='true' className='size-3.5' />
                        Start over
                    </button>
                )}
                {mode === 'tiles' ? (
                    <button type='button' onClick={() => setMode('type')} className={LINK}>
                        <KeyboardIcon aria-hidden='true' className='size-3.5' />
                        Type the code myself
                    </button>
                ) : (
                    <button type='button' onClick={() => setMode('tiles')} className={LINK}>
                        <LayoutGridIcon aria-hidden='true' className='size-3.5' />
                        Use the pieces
                    </button>
                )}
            </div>
        </div>
    )
}

export default YourTurn
