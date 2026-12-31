import React from 'react'
import { cn } from '@/lib/utils'
import { getTone } from '@/components/code-view/tones'

type TagProps = {
    label: string
    // the cheat sheet entry that explains the part, which gives the badge its color
    id: string | null
    // moves it up, for a long part whose end is out of view
    lift?: number
}

// The name of a part: a badge just below the bottom left of its box. It is low enough to fit in
// the gap between two rows.
const Tag: React.FC<TagProps> = ({ label, id, lift = 0 }) => (
    <span
        className={cn('absolute left-0 top-full h-[13px] whitespace-nowrap rounded-[5px] px-1.5 font-sans text-[11px] font-medium leading-[13px] text-white shadow-xs transition-colors duration-200', getTone(id).tag)}
        style={{ marginTop: 1 - lift }}
    >
        {label}
    </span>
)

export default Tag
