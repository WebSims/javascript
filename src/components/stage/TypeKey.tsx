import React from 'react'
import { ValueType } from '@/core/stepViews'
import { TYPE_LOOKS, TYPE_ORDER } from '@/components/stage/colors'
import Token from '@/components/stage/Token'

type TypeKeyProps = {
    // the types of value this program shows at some step
    types: Set<ValueType>
}

// The key to the stage: one token of each type of value the program uses, with a plain word for it.
// It is one row. Where the row is too long for the screen, it can be swiped sideways. Cards and
// lines that pass under it show through only faintly, so it stays easy to read.
const TypeKey: React.FC<TypeKeyProps> = ({ types }) => (
    <ul
        aria-label='Types of values in this program'
        data-no-drag=''
        className='flex w-fit max-w-full cursor-default touch-pan-x items-center gap-3 overflow-x-auto rounded-lg bg-slate-100/85 p-1 scrollbar-none [&::-webkit-scrollbar]:hidden'
    >
        {TYPE_ORDER.filter(type => types.has(type)).map(type => (
            <li key={type} title={type} className='flex items-center gap-1.5 whitespace-nowrap text-xs font-medium text-slate-500'>
                <Token value={{ text: TYPE_LOOKS[type].sample, type }} className='text-[11px] leading-4' />
                {TYPE_LOOKS[type].word}
            </li>
        ))}
    </ul>
)

export default TypeKey
