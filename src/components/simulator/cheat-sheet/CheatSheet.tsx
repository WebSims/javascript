import React from 'react'

import { cn } from '@/lib/utils'
import { useCodeLink } from '@/hooks/useCodeLink'
import { isUnder } from '@/components/code-view/marks'
import { getTone } from '@/components/code-view/tones'
import CheatSheetBox from './components/CheatSheetBox'
import { SHEET, SheetEntry, flattenEntries } from './sheet'

type GroupHeadProps = {
    group: SheetEntry
}

// The name of a group, in its color, and how many of its entries the code uses. Pointing at it
// washes every part of the group in the code.
const GroupHead: React.FC<GroupHeadProps> = ({ group }) => {
    const { spot, pick, counts, setHover, togglePick } = useCodeLink()
    const tone = getTone(group.id)
    const leaves = flattenEntries(group.items).filter(entry => entry.items.length === 0)
    const used = leaves.filter(entry => counts[entry.id]).length
    const isSpot = spot?.id === group.id
    const isOnPath = Boolean(spot?.id && isUnder(spot.id, group.id))
    const isPicked = pick?.from === 'sheet' && pick.id === group.id

    return (
        <button
            type="button"
            data-entry={group.id}
            aria-pressed={isPicked}
            onMouseEnter={() => setHover({ from: 'sheet', id: group.id })}
            onMouseLeave={() => setHover(null)}
            onFocus={() => setHover({ from: 'sheet', id: group.id })}
            onBlur={() => setHover(null)}
            onClick={() => togglePick({ from: 'sheet', id: group.id })}
            className={cn(
                'mx-1.5 mb-1 flex flex-none items-center gap-2 rounded-md px-2 py-1 text-left text-sm outline-none transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-slate-300',
                (isSpot || isPicked) && tone.marker,
            )}
        >
            <span aria-hidden="true" className={cn('h-2 w-2 flex-none rounded-full', tone.dot)} />
            <span className={cn('font-semibold transition-colors duration-200', isOnPath ? tone.ink : 'text-slate-900')}>{group.title}</span>
            <span className="ml-auto text-xs text-slate-500">{used} of {leaves.length} in your code</span>
        </button>
    )
}

// The whole cheat sheet, one column per group.
const CheatSheet: React.FC = () => (
    <div className="flex h-full divide-x divide-slate-100">
        {SHEET.map((group) => (
            <section key={group.id} aria-label={group.title} className="flex h-full min-w-0 flex-1 flex-col pt-2">
                <GroupHead group={group} />
                <div className="min-h-0 flex-1">
                    <CheatSheetBox group={group} />
                </div>
            </section>
        ))}
    </div>
)

export default CheatSheet
