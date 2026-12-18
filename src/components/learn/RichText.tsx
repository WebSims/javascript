import React from 'react'
import { cn } from '@/lib/utils'

type RichTextProps = {
    text: string
    className?: string
}

// The texts of a lesson mark `code` and **key words**. Everything else is shown as it is.
const RichText: React.FC<RichTextProps> = ({ text, className }) => (
    <span className={className}>
        {text.split(/(`[^`]+`|\*\*[^*]+\*\*)/).map((piece, index) => {
            if (piece.startsWith('`')) {
                return (
                    <code key={index} className={cn('rounded-md bg-slate-900/6 px-1 py-0.5 font-code text-[0.92em] font-medium text-slate-900')}>
                        {piece.slice(1, -1)}
                    </code>
                )
            }
            if (piece.startsWith('**')) return <strong key={index} className='font-semibold text-slate-950'>{piece.slice(2, -2)}</strong>
            return <React.Fragment key={index}>{piece}</React.Fragment>
        })}
    </span>
)

export default RichText
