import React from 'react'
import { CircleCheckIcon, PencilIcon, RotateCcwIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import RichText from '@/components/learn/RichText'
import Stars from '@/components/learn/Stars'
import { Lesson, LessonProgress } from '@/lessons/types'

type RecapProps = {
    lesson: Lesson
    progress: LessonProgress | undefined
    onStartTry: () => void
    onRestart: () => void
}

// The end of a lesson: what it taught, the stars, and the way on to "Your turn".
const Recap: React.FC<RecapProps> = ({ lesson, progress, onStartTry, onRestart }) => (
    <div className='space-y-3'>
        <div className='rounded-2xl border border-slate-200 bg-white p-3 sm:p-4'>
            <Stars progress={progress} size='big' className='mb-4' />
            <h2 className='text-xs font-semibold uppercase tracking-wide text-slate-500'>You learned</h2>
            <ul className='mt-2 space-y-1.5'>
                {lesson.learned.map(item => (
                    <li key={item} className='flex items-start gap-2 text-sm leading-relaxed text-slate-700'>
                        <CircleCheckIcon aria-hidden='true' className='mt-0.5 size-4 shrink-0 text-emerald-600' />
                        <RichText text={item} />
                    </li>
                ))}
            </ul>
        </div>

        <div className='rounded-2xl border-2 border-dashed border-amber-300 bg-amber-50 p-3 sm:p-4'>
            <h2 className='text-xs font-semibold uppercase tracking-wide text-amber-700'>Your turn</h2>
            <p className='mt-1 text-sm leading-relaxed text-slate-800'><RichText text={lesson.challenge.task} /></p>
            <Button onClick={onStartTry} size='sm' className='mt-3 bg-amber-500 text-slate-950 hover:bg-amber-400'>
                <PencilIcon aria-hidden='true' />
                {progress?.turn ? 'Change the code again' : 'Change the code'}
            </Button>
        </div>

        <button type='button' onClick={onRestart} className='inline-flex items-center gap-1.5 rounded-sm text-xs text-slate-500 outline-none hover:text-slate-800 focus-visible:ring-2 focus-visible:ring-blue-300'>
            <RotateCcwIcon aria-hidden='true' className='size-3.5' />
            Start this lesson again
        </button>
    </div>
)

export default Recap
