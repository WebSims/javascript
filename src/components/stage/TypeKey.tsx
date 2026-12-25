import React, { useLayoutEffect, useRef, useState } from 'react'
import { ValueType } from '@/core/stepViews'
import { toMark } from '@/core/stepViews/scrolls'
import { TYPE_LOOKS, TYPE_ORDER } from '@/components/stage/colors'
import Token from '@/components/stage/Token'

// the symbol that stands for any function of the program
const SAMPLE_MARK = toMark(0)

type TypeKeyProps = {
    // the types of value this program shows at some step
    types: Set<ValueType>
}

// The key to the stage: one token of each type of value the program uses, with a plain word for it.
// It is one row. Where the row is too long for the screen, it can be swiped sideways. Cards and
// lines that pass under it show through only faintly, so it stays easy to read.
const TypeKey: React.FC<TypeKeyProps> = ({ types }) => {
    const listRef = useRef<HTMLUListElement>(null)
    // Longer than its room: then the keyboard can reach it too, and the arrow keys scroll it.
    const [isCut, setIsCut] = useState(false)

    useLayoutEffect(() => {
        const list = listRef.current
        if (!list) return
        const measure = () => setIsCut(list.scrollWidth > list.clientWidth + 1)
        measure()
        const observer = new ResizeObserver(measure)
        observer.observe(list)
        return () => observer.disconnect()
    }, [types.size])

    return (
        <ul
            ref={listRef}
            aria-label='Types of values in this program'
            data-no-drag=''
            tabIndex={isCut ? 0 : undefined}
            // with the keyboard on the row, the arrow keys scroll it and do not step the run
            onKeyDown={event => {
                if (isCut && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) event.stopPropagation()
            }}
            className='flex w-fit max-w-full cursor-default touch-pan-x items-center gap-3 overflow-x-auto rounded-lg bg-slate-100/85 p-1 scrollbar-none focus-visible:outline-2 focus-visible:outline-blue-600 [&::-webkit-scrollbar]:hidden'
        >
            {TYPE_ORDER.filter(type => types.has(type)).map(type => (
                <li key={type} title={type} className='flex items-center gap-1.5 whitespace-nowrap text-xs font-medium text-slate-500'>
                    <Token value={{ text: TYPE_LOOKS[type].sample, type, ...(type === 'function' ? { mark: SAMPLE_MARK } : null) }} className='text-[11px] leading-4' />
                    {TYPE_LOOKS[type].word}
                </li>
            ))}
        </ul>
    )
}

export default TypeKey
