import React, { useEffect, useRef } from 'react'
import gsap from 'gsap'
import { PinIcon } from 'lucide-react'

import { cn } from '@/lib/utils'
import { useCodeLink } from '@/hooks/useCodeLink'
import { isUnder } from '@/components/code-view/marks'
import { getTone } from '@/components/code-view/tones'
import { isMotionReduced } from '@/components/stage/motion'
import { SheetEntry } from '../sheet'

type CountProps = {
    value: number
    className?: string
}

// How often an entry shows up in the code. It pops when it appears and when the number changes,
// so the sheet answers what was just typed.
const Count: React.FC<CountProps> = ({ value, className }) => {
    const ref = useRef<HTMLSpanElement>(null)

    useEffect(() => {
        if (!ref.current || isMotionReduced()) return
        const tween = gsap.fromTo(ref.current, { scale: 0.4 }, { scale: 1, duration: 0.45, ease: 'back.out(3)' })
        return () => {
            tween.progress(1).kill()
        }
    }, [value])

    return (
        <span ref={ref} title={`${value} in your code`} className={cn('min-w-5 flex-none rounded-full px-1.5 text-center text-[11px] font-semibold leading-5', className)}>
            {value}
        </span>
    )
}

interface CheatSheetItemsProps {
    items: SheetEntry[]
}

// The entries of the cheat sheet, each a button. Pointing at one washes every part of that kind
// in the code; a click keeps it. Entries the code does not use yet are dimmed.
const CheatSheetItems: React.FC<CheatSheetItemsProps> = ({ items }) => {
    const { spot, pick, counts, setHover, togglePick } = useCodeLink()

    return (
        <ul className="flex flex-col">
            {items.map((item) => {
                const tone = getTone(item.id)
                const count = counts[item.id] ?? 0
                const isSpot = spot?.id === item.id
                const isOnPath = Boolean(spot?.id && isUnder(spot.id, item.id))
                const isPicked = pick?.from === 'sheet' && pick.id === item.id
                const isLeaf = item.items.length === 0
                return (
                    <li key={item.id}>
                        <button
                            type="button"
                            data-entry={item.id}
                            aria-pressed={isPicked}
                            onMouseEnter={() => setHover({ from: 'sheet', id: item.id })}
                            onMouseLeave={() => setHover(null)}
                            onFocus={() => setHover({ from: 'sheet', id: item.id })}
                            onBlur={() => setHover(null)}
                            onClick={() => togglePick({ from: 'sheet', id: item.id })}
                            className={cn(
                                'relative flex w-full items-center gap-2 rounded-md px-2 py-1 text-left text-sm leading-5 outline-none transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-slate-300',
                                isOnPath ? tone.ink : count > 0 ? 'text-slate-900' : 'text-slate-500',
                                isSpot && 'font-medium',
                            )}
                        >
                            <span className="min-w-0">{item.title}</span>
                            {isLeaf && count > 0 && <Count value={count} className={tone.count} />}
                            {isPicked && <PinIcon aria-label="Kept" className={cn('h-3.5 w-3.5 flex-none', tone.ink)} />}
                            {item.example && (
                                <code className="ml-auto hidden max-w-[45%] flex-none truncate pl-2 font-code text-xs font-normal text-slate-500 @sm:inline">
                                    {item.example}
                                </code>
                            )}
                        </button>
                        {!isLeaf && (
                            <div className={cn('ml-3 border-l pl-1.5 transition-colors duration-200', isOnPath && !isSpot ? tone.rail : 'border-slate-100')}>
                                <CheatSheetItems items={item.items} />
                            </div>
                        )}
                    </li>
                )
            })}
        </ul>
    )
}

export default CheatSheetItems
