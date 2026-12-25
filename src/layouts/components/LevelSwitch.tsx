import React from 'react'
import { useLevel } from '@/hooks/useLevel'
import { LEVELS, type Level } from '@/lib/level'
import { cn } from '@/lib/utils'

const NAMES: Record<Level, string> = {
    beginner: 'Beginner',
    advanced: 'Advanced',
}

const NOTES: Record<Level, string> = {
    beginner: 'Plain words, like memory and box',
    advanced: 'JavaScript words, like heap, call stack and closure',
}

type LevelSwitchProps = {
    // 'wide': each level with its note below it, for the phone menu
    look?: 'small' | 'wide'
    className?: string
}

// Two buttons side by side: the one that is pressed is the level of the words.
const LevelSwitch: React.FC<LevelSwitchProps> = ({ look = 'small', className }) => {
    const { level, setLevel } = useLevel()
    const isWide = look === 'wide'

    return (
        <div
            role="group"
            aria-label="Words for"
            data-level-switch
            className={cn(
                'flex shrink-0 rounded-lg border border-slate-200 bg-slate-100 p-0.5',
                isWide && 'w-full',
                className,
            )}
        >
            {LEVELS.map(each => (
                <button
                    key={each}
                    type="button"
                    data-level={each}
                    aria-pressed={each === level}
                    aria-description={isWide ? undefined : NOTES[each]}
                    onClick={() => setLevel(each)}
                    className={cn(
                        'rounded-md font-medium text-slate-600 transition-colors hover:text-slate-900 aria-pressed:hover:text-white focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-blue-600 aria-pressed:bg-slate-900 aria-pressed:text-white aria-pressed:shadow-sm',
                        isWide ? 'flex-1 px-3 py-2 text-left text-sm' : 'px-2.5 py-1 text-xs',
                    )}
                >
                    <span className="block">{NAMES[each]}</span>
                    {isWide && <span className="block text-xs font-normal opacity-75">{NOTES[each]}</span>}
                </button>
            ))}
        </div>
    )
}

export default LevelSwitch
