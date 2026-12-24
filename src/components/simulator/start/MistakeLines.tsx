import React from 'react'
import type { CodeExcerpt } from '@/lib/codeError'
import { cn } from '@/lib/utils'
import CodeText from '@/components/code/CodeText'
import '@fontsource/jetbrains-mono/latin-500.css'

type MistakeLinesProps = {
    excerpt: CodeExcerpt
    // false marks the whole line only, with no mark under one place of it
    hasMark?: boolean
    label?: string
    className?: string
}

// A few lines of the code around a mistake, with a mark under the place of the mistake.
const MistakeLines: React.FC<MistakeLinesProps> = ({ excerpt, hasMark = true, label = 'The lines around the mistake', className }) => (
    <pre aria-label={label} className={cn('overflow-x-auto rounded-xl bg-slate-50 py-3 pl-2 pr-4 font-code text-sm leading-6 text-slate-900', className)}>
        {excerpt.lines.map(line => (
            <React.Fragment key={line.number}>
                <div className={line.number === excerpt.markLine ? 'bg-rose-50' : undefined}>
                    <span aria-hidden='true' className='inline-block w-8 select-none pr-3 text-right text-slate-500'>{line.number}</span>
                    {line.text ? <CodeText code={line.text} /> : ' '}
                </div>
                {hasMark && line.number === excerpt.markLine && (
                    <div aria-hidden='true' className='bg-rose-50 font-bold leading-4 text-rose-600'>
                        <span className='inline-block w-8' />
                        {' '.repeat(excerpt.markColumn - 1)}^
                    </div>
                )}
            </React.Fragment>
        ))}
    </pre>
)

export default MistakeLines
