import React from 'react'
import { Link } from 'react-router'
import { CircleCheckIcon, FlameIcon, PencilIcon, RotateCcwIcon, TargetIcon, ZapIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import RichText from '@/components/learn/RichText'
import Stars from '@/components/learn/Stars'
import { LessonRun } from '@/containers/learn/useLessonRun'
import { getWords } from '@/lessons/words'

type RecapProps = {
    run: LessonRun
    // days in a row with a finished lesson, today counted
    streak: number
}

const Stat: React.FC<{ icon: React.ReactNode, value: string, label: string }> = ({ icon, value, label }) => (
    <div className='flex flex-1 flex-col items-center rounded-xl border-2 border-slate-200 px-1 py-2 text-center'>
        <span className='flex items-center gap-1 text-base font-bold text-slate-950'>{icon}{value}</span>
        <span className='text-[11px] font-medium uppercase tracking-wide text-slate-500'>{label}</span>
    </div>
)

// The end of a lesson: the stars and points it gave, the questions to practice again, what it
// taught, the words programmers use for it, and the way on to "Your turn".
const Recap: React.FC<RecapProps> = ({ run, streak }) => {
    const { lesson, progress, questionCount, missed, wrongCount, earnedXp } = run
    const words = getWords(lesson.id)
    const accuracy = questionCount > 0 ? Math.round((questionCount - missed.length) / questionCount * 100) : 100

    return (
        <div className='space-y-3'>
            <div className='rounded-2xl border border-slate-200 bg-white p-3 sm:p-4'>
                <Stars progress={progress} size='big' />
                <div className='mt-3 flex gap-2'>
                    <Stat icon={<ZapIcon aria-hidden='true' className='size-4 fill-amber-400 text-amber-500' />} value={`+${earnedXp}`} label='XP' />
                    <Stat icon={<TargetIcon aria-hidden='true' className='size-4 text-emerald-600' />} value={`${accuracy}%`} label='First try' />
                    <Stat icon={<FlameIcon aria-hidden='true' className='size-4 fill-orange-400 text-orange-500' />} value={String(streak)} label={streak === 1 ? 'Day' : 'Days in a row'} />
                </div>

                {wrongCount > 0 && (
                    <div className='mt-3 rounded-xl bg-rose-50 p-3'>
                        <p className='text-sm leading-snug text-slate-800'>
                            {wrongCount === 1 ? 'One question went wrong.' : `${wrongCount} questions went wrong.`} Get {wrongCount === 1 ? 'it' : 'them'} right to earn the middle star.
                        </p>
                        <Button onClick={run.practice} size='sm' className='mt-2 bg-rose-600 text-white hover:bg-rose-700'>
                            <RotateCcwIcon aria-hidden='true' />
                            Practice {wrongCount === 1 ? 'my mistake' : `my ${wrongCount} mistakes`}
                        </Button>
                    </div>
                )}

                <h2 className='mt-4 text-xs font-semibold uppercase tracking-wide text-slate-500'>You learned</h2>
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
                <Button onClick={run.startTry} size='sm' className='mt-3 bg-amber-500 text-slate-950 hover:bg-amber-400'>
                    <PencilIcon aria-hidden='true' />
                    {progress?.turn ? 'Build the code again' : 'Build the code'}
                </Button>
            </div>

            {/* After "Your turn": the words are for reading on, the code to build comes first. */}
            {words.length > 0 && (
                <div className='rounded-2xl border border-slate-200 bg-white p-3 sm:p-4'>
                    <div className='flex items-baseline justify-between gap-2'>
                        <h2 className='text-xs font-semibold uppercase tracking-wide text-slate-500'>Words programmers use</h2>
                        <Link to='/learn/words' className='shrink-0 rounded-sm text-xs text-slate-500 underline underline-offset-2 outline-none hover:text-slate-800 focus-visible:ring-2 focus-visible:ring-blue-300'>All words</Link>
                    </div>
                    <dl className='mt-2 space-y-1.5'>
                        {words.map(word => (
                            <div key={word.name} className='text-sm leading-relaxed text-slate-700'>
                                <dt className='inline font-code font-semibold text-slate-950'>{word.name}</dt>
                                <dd className='inline'>{': '}<RichText text={word.means} /></dd>
                            </div>
                        ))}
                    </dl>
                </div>
            )}

            <button type='button' onClick={run.restart} className='inline-flex items-center gap-1.5 rounded-sm text-xs text-slate-500 outline-none hover:text-slate-800 focus-visible:ring-2 focus-visible:ring-blue-300'>
                <RotateCcwIcon aria-hidden='true' className='size-3.5' />
                Start this lesson again
            </button>
        </div>
    )
}

export default Recap
