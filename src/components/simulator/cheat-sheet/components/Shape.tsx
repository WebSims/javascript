import React from 'react'

import { cn } from '@/lib/utils'
import { useLevel } from '@/hooks/useLevel'
import CodeText from '@/components/code/CodeText'
import { BlankSort, readPattern } from '../sheet'

// The color of a blank says what fits: a value, a name in memory, or a step.
const BLANK_INK: Record<BlankSort, string> = {
    value: 'text-teal-600',
    name: 'text-orange-600',
    step: 'text-indigo-600',
}

// How much a shape says: a kind the code doesn't use stays gray, a used one has the colors of
// code, and the one that is pointed at also shows what its blanks take.
export type Voice = 'quiet' | 'used' | 'lit'

// The shape of a kind of code in one line, with its blanks as words in italics, the way the
// printed sheet writes them.
const Shape: React.FC<{ pattern: string, voice: Voice, className?: string }> = ({ pattern, voice, className }) => {
    const { level } = useLevel()
    return (
        <code className={cn('whitespace-pre font-code', voice === 'quiet' ? 'text-slate-500' : 'text-slate-800', className)}>
            {readPattern(pattern, level).map((piece, index) => {
                if (piece.blank) return <i key={index} className={cn('transition-colors duration-150', voice === 'lit' && BLANK_INK[piece.blank])}>{piece.text}</i>
                return voice === 'quiet' ? piece.text : <CodeText key={index} code={piece.text} />
            })}
        </code>
    )
}

export default Shape
