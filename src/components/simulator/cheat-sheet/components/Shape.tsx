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

// The shape of a kind of code in one line: the fixed code in bold, and its blanks as colored
// words in italics, the way the printed sheet writes them.
const Shape: React.FC<{ pattern: string, className?: string }> = ({ pattern, className }) => {
    const { level } = useLevel()
    return (
        <code className={cn('whitespace-pre font-code text-[11px] font-semibold text-slate-800', className)}>
            {readPattern(pattern, level).map((piece, index) => piece.blank
                ? <i key={index} className={cn('font-normal', BLANK_INK[piece.blank])}>{piece.text}</i>
                : <CodeText key={index} code={piece.text} />)}
        </code>
    )
}

export default Shape
