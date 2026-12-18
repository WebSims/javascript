import React from 'react'
import { cn } from '@/lib/utils'
import { Beat } from '@/lessons/types'

type BeatDotsProps = {
    beats: Beat[]
    beatIndex: number
    isDisabled: boolean
    onJump: (beatIndex: number) => void
    className?: string
}

// The parts of a lesson as a row of dots, like the chapters of a video. A ring is a part with
// a question. A press goes to the start of that part.
const BeatDots: React.FC<BeatDotsProps> = ({ beats, beatIndex, isDisabled, onJump, className }) => (
    <div role='group' aria-label='Parts of this lesson' className={cn('flex items-center gap-1.5', className)}>
        {beats.map((beat, index) => (
            <button
                key={index}
                type='button'
                disabled={isDisabled}
                onClick={() => onJump(index)}
                aria-label={`Part ${index + 1} of ${beats.length}${beat.question ? ', with a question' : ''}`}
                aria-current={index === beatIndex ? 'step' : undefined}
                className='group flex h-6 items-center justify-center outline-none'
            >
                <span
                    className={cn(
                        'block h-2.5 rounded-full transition-all duration-300 group-hover:scale-125 group-focus-visible:ring-2 group-focus-visible:ring-blue-400 group-focus-visible:ring-offset-2',
                        index === beatIndex ? 'w-7 bg-blue-700' : 'w-2.5',
                        index < beatIndex && 'bg-blue-300',
                        index > beatIndex && (beat.question ? 'border-2 border-slate-300 bg-white' : 'bg-slate-200'),
                    )}
                />
            </button>
        ))}
    </div>
)

export default BeatDots
