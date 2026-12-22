import React, { useEffect, useRef } from 'react'
import { Link } from 'react-router'
import { ArrowRightIcon, BookAIcon, CircleCheckIcon, CircleIcon, CodeIcon, DumbbellIcon, ExternalLinkIcon, FlameIcon, MapIcon, PlayIcon, StarIcon, ZapIcon } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import MainLayout from '@/layouts/MainLayout'
import Coach from '@/components/learn/Coach'
import RichText from '@/components/learn/RichText'
import { throwConfetti } from '@/components/learn/confetti'
import { usePageTitle } from '@/hooks/usePageTitle'
import { useScrollPlace } from '@/hooks/useScrollPlace'
import { LESSONS, UNITS } from '@/lessons/lessons'
import { NEXT_TOPICS, READ_ON } from '@/lessons/next'
import { PATH_STEPS, getNextStep } from '@/lessons/path'
import { STARS_PER_LESSON, countAllStars, getDay, getStreak, useProgress } from '@/lessons/progress'
import { ALL_WORDS } from '@/lessons/words'

const CARD = 'rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5'
const HEADING = 'text-xs font-semibold uppercase tracking-wide text-slate-500'

const Stat: React.FC<{ icon: React.ReactNode, value: string, label: string }> = ({ icon, value, label }) => (
    <li className='flex items-center gap-2 rounded-2xl border-2 border-slate-200 bg-white px-3 py-1.5 shadow-sm'>
        {icon}
        <span className='text-left leading-tight'>
            <span className='block text-base font-bold text-slate-950'>{value}</span>
            <span className='block text-[11px] font-medium uppercase tracking-wide text-slate-500'>{label}</span>
        </span>
    </li>
)

// One way to go on inside this site.
const Way: React.FC<{ to: string, icon: LucideIcon, title: string, text: string }> = ({ to, icon: Icon, title, text }) => (
    <Link to={to} className='group flex items-center gap-3 rounded-xl border-2 border-slate-200 bg-white px-3 py-2.5 outline-none transition-colors hover:border-blue-300 hover:bg-blue-50 focus-visible:ring-2 focus-visible:ring-blue-300'>
        <span className='flex size-10 shrink-0 items-center justify-center rounded-full bg-blue-100 text-blue-800'><Icon aria-hidden='true' className='size-5' /></span>
        <span className='min-w-0 flex-1'>
            <span className='block text-sm font-bold text-slate-950'>{title}</span>
            <span className='block text-sm leading-snug text-slate-600'>{text}</span>
        </span>
        <ArrowRightIcon aria-hidden='true' className='size-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-1' />
    </Link>
)

// The end of the path, and what comes after it: what the learner can do now, the next topics
// as examples the simulator plays, ways to keep going here, and books to read on with.
const NextPage: React.FC = () => {
    const { progress, stats } = useProgress()
    const rootRef = useRef<HTMLDivElement>(null)
    const doneCount = PATH_STEPS.filter(step => progress[step.id]?.done).length
    const isAllDone = doneCount === PATH_STEPS.length
    const nextStep = getNextStep(progress)
    const streak = getStreak(stats, getDay())
    usePageTitle(isAllDone ? 'You finished the path' : 'What next?', 'Lessons')
    const scrollRef = useRef<HTMLDivElement>(null)
    useScrollPlace(scrollRef)

    useEffect(() => {
        if (isAllDone) throwConfetti(rootRef.current, 60)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])

    const allLessons = (
        <Button asChild variant='outline' size='sm'>
            <Link to='/learn'>
                <MapIcon aria-hidden='true' />
                All lessons
            </Link>
        </Button>
    )

    return (
        <MainLayout headerActions={allLessons}>
            <div ref={scrollRef} className='h-full overflow-y-auto bg-slate-100 bg-[radial-gradient(circle,#cbd5e1_1px,transparent_1.5px)] bg-size-[28px_28px]'>
                <main className='mx-auto max-w-2xl space-y-5 px-4 pb-16 pt-8 lg:pt-12'>
                    <div ref={rootRef} className='flex flex-col items-center text-center'>
                        <Coach mood='happy' className='size-20' />
                        <h1 className='mt-3 text-3xl font-bold tracking-tight text-slate-950 lg:text-4xl'>{isAllDone ? 'You finished the path!' : 'What comes after the path'}</h1>
                        <p className='mt-2 max-w-xl text-base leading-relaxed text-slate-600'>
                            {isAllDone
                                ? 'Every lesson, reading, puzzle, bug hunt and project is done. You can read code, find a mistake and write a small program of your own.'
                                : `You have done ${doneCount} of the ${PATH_STEPS.length} steps of the path. Here is where it leads, and what waits after it.`}
                        </p>
                        {!isAllDone && nextStep && (
                            <Button asChild className='mt-4 h-11 rounded-xl bg-blue-700 px-5 text-base font-semibold text-white hover:bg-blue-800'>
                                <Link to={nextStep.to}>
                                    <PlayIcon aria-hidden='true' fill='currentColor' />
                                    Go on: {nextStep.title}
                                </Link>
                            </Button>
                        )}
                        <ul aria-label='What you earned' className='mt-4 flex flex-wrap justify-center gap-2'>
                            <Stat icon={<CircleCheckIcon aria-hidden='true' className='size-6 text-emerald-600' />} value={`${doneCount} / ${PATH_STEPS.length}`} label='Steps' />
                            <Stat icon={<StarIcon aria-hidden='true' className='size-6 fill-amber-400 text-amber-500' />} value={`${countAllStars(progress)} / ${LESSONS.length * STARS_PER_LESSON}`} label='Stars' />
                            <Stat icon={<ZapIcon aria-hidden='true' className='size-6 fill-amber-400 text-amber-500' />} value={String(stats.xp)} label='XP' />
                            <Stat icon={<FlameIcon aria-hidden='true' className={cn('size-6', streak > 0 ? 'fill-orange-400 text-orange-500' : 'fill-slate-200 text-slate-300')} />} value={String(streak)} label={streak === 1 ? 'Day in a row' : 'Days in a row'} />
                        </ul>
                    </div>

                    <section aria-labelledby='next-can' className={CARD}>
                        <h2 id='next-can' className={HEADING}>{isAllDone ? 'What you can do now' : 'What the path teaches'}</h2>
                        <ul className='mt-2 space-y-2'>
                            {UNITS.map((unit, index) => {
                                const steps = PATH_STEPS.filter(step => step.unitNumber === index + 1)
                                const isDone = steps.every(step => progress[step.id]?.done)
                                const Icon = isDone ? CircleCheckIcon : CircleIcon
                                return (
                                    <li key={unit.id} className='flex items-start gap-2 text-sm leading-relaxed text-slate-700'>
                                        <Icon aria-label={isDone ? 'Done' : 'Not done yet'} className={cn('mt-0.5 size-4 shrink-0', isDone ? 'text-emerald-600' : 'text-slate-300')} />
                                        <span><strong className='font-semibold text-slate-950'>{unit.title}.</strong> {unit.summary}</span>
                                    </li>
                                )
                            })}
                        </ul>
                    </section>

                    <section aria-labelledby='next-watch' className={CARD}>
                        <h2 id='next-watch' className={HEADING}>Watch these next</h2>
                        <p className='mt-1 text-sm leading-relaxed text-slate-600'>JavaScript goes on after the path. These programs run in the same view you know, one small step at a time.</p>
                        {/* They open in the run view, as the heading says: an example opens as code otherwise. */}
                        <ol className='mt-3 space-y-2'>
                            {NEXT_TOPICS.map((topic, index) => (
                                <li key={topic.exampleId}>
                                    <Link to={{ pathname: `/examples/${topic.exampleId}`, search: '?mode=run' }} className='group flex items-center gap-3 rounded-xl border-2 border-slate-200 bg-white px-3 py-2.5 outline-none transition-colors hover:border-amber-400 hover:bg-amber-50 focus-visible:ring-2 focus-visible:ring-amber-300'>
                                        <span aria-hidden='true' className='flex size-8 shrink-0 items-center justify-center rounded-full bg-amber-400 text-sm font-bold text-slate-950'>{index + 1}</span>
                                        <span className='min-w-0 flex-1'>
                                            <span className='block text-sm font-bold text-slate-950'>{topic.title}</span>
                                            <span className='block text-sm leading-snug text-slate-600'><RichText text={topic.why} /></span>
                                        </span>
                                        <PlayIcon aria-hidden='true' className='size-4 shrink-0 text-amber-600 transition-transform group-hover:translate-x-1' />
                                    </Link>
                                </li>
                            ))}
                        </ol>
                    </section>

                    <section aria-labelledby='next-here' className={CARD}>
                        <h2 id='next-here' className={HEADING}>Keep going here</h2>
                        <div className='mt-3 space-y-2'>
                            <Way to='/' icon={CodeIcon} title='Write your own code' text='In the playground you write any program and watch it run the same way.' />
                            <Way to='/learn/practice' icon={DumbbellIcon} title='Practice' text='Questions of your lessons come back, so you keep what you learned.' />
                            <Way to='/learn/words' icon={BookAIcon} title='Words programmers use' text={`The ${ALL_WORDS.length} words of the lessons, to look up when you read on.`} />
                        </div>
                    </section>

                    <section aria-labelledby='next-read' className={CARD}>
                        <h2 id='next-read' className={HEADING}>Read on</h2>
                        <p className='mt-1 text-sm leading-relaxed text-slate-600'>Free, and written by other people. They use the words of the list above.</p>
                        <ul className='mt-3 space-y-3'>
                            {READ_ON.map(book => (
                                <li key={book.url} className='text-sm leading-relaxed text-slate-700'>
                                    <a href={book.url} target='_blank' rel='noreferrer' className='inline-flex items-center gap-1.5 rounded-sm font-semibold text-blue-700 underline underline-offset-2 outline-none hover:text-blue-900 focus-visible:ring-2 focus-visible:ring-blue-300'>
                                        {book.title}
                                        <ExternalLinkIcon aria-label='opens in a new tab' className='size-3.5' />
                                    </a>
                                    <span className='block'>{book.why}</span>
                                </li>
                            ))}
                        </ul>
                    </section>
                </main>
            </div>
        </MainLayout>
    )
}

export default NextPage
