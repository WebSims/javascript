import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router'
import gsap from 'gsap'
import { ArrowRightIcon, BookAIcon, BugIcon, CheckIcon, CodeIcon, DumbbellIcon, FlameIcon, GlassesIcon, HammerIcon, PlayIcon, PuzzleIcon, StarIcon, ZapIcon } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import MainLayout from '@/layouts/MainLayout'
import { usePageTitle } from '@/hooks/usePageTitle'
import { useScrollPlace } from '@/hooks/useScrollPlace'
import Coach from '@/components/learn/Coach'
import PathTrail, { TrailPoint } from '@/components/learn/PathTrail'
import Stars from '@/components/learn/Stars'
import { isMotionReduced } from '@/components/stage/motion'
import { useResponsive } from '@/hooks/useResponsive'
import { LESSONS, UNITS } from '@/lessons/lessons'
import { Lesson, Unit } from '@/lessons/types'
import { PATH_STEPS, getNextStep } from '@/lessons/path'
import { STARS_PER_LESSON, countAllStars, countDone, getDay, getStreak, useProgress } from '@/lessons/progress'
import { SESSION_SIZE, countReady, pickSession, readReview } from '@/lessons/review'

// The trail swings from side to side, each stop toward its own card: where a lesson's stop
// sits, in swings from the middle.
const SWING = [1, -1]
// The sizes of the trail, in pixels: how tall a lesson's row is, how wide the trail's own
// column is, and how far a stop swings. A wide screen has cards on both sides of the trail.
// `head` is how tall the row of a unit's heading is, `extra` the row of its reading, puzzle, bug hunt or project.
const WIDE = { row: 152, column: 208, swing: 60, head: 112, extra: 104 }
const NARROW = { row: 176, column: 64, swing: 7, head: 104, extra: 152 }

// What a unit has after its lessons: its reading, its puzzle, its bug hunt and its project.
type Extra = {
    // what was earned is kept under it
    id: string
    title: string
    to: string
    label: string
    blurb: string
    icon: LucideIcon
    top: number
}

// Where everything on the path stands, from the top down: the heading of each unit, then its
// lessons, then its reading, its puzzle, its bug hunt and its project. `top` is in pixels, `index` is the place of a lesson among all lessons.
const layoutPath = (sizes: typeof WIDE) => {
    const heads: { unit: Unit, number: number, top: number }[] = []
    const stops: { lesson: Lesson, index: number, top: number }[] = []
    const extras: Extra[] = []
    let top = 0
    UNITS.forEach((unit, unitIndex) => {
        const number = unitIndex + 1
        heads.push({ unit, number, top })
        top += sizes.head
        unit.lessons.forEach(lesson => {
            stops.push({ lesson, index: stops.length, top })
            top += sizes.row
        })
        const { reading, puzzle, bug, project } = unit
        const found: Omit<Extra, 'top'>[] = []
        if (reading) found.push({ id: reading.id, title: reading.title, to: `/learn/read/${unit.id}`, label: `Unit ${number} reading`, blurb: 'Say what a program is for, before it runs.', icon: GlassesIcon })
        if (puzzle) found.push({ id: puzzle.id, title: puzzle.title, to: `/learn/puzzle/${unit.id}`, label: `Unit ${number} puzzle`, blurb: 'Put the lines of a program in order.', icon: PuzzleIcon })
        if (bug) found.push({ id: bug.id, title: bug.title, to: `/learn/bug/${unit.id}`, label: `Unit ${number} bug hunt`, blurb: 'Find the line that is wrong, and fix it.', icon: BugIcon })
        if (project) found.push({ id: project.id, title: project.title, to: `/learn/project/${unit.id}`, label: `Unit ${number} project`, blurb: 'Write a small program of your own.', icon: HammerIcon })
        found.forEach(extra => {
            extras.push({ ...extra, top })
            top += sizes.extra
        })
    })
    return { heads, stops, extras, height: top }
}

// One number the learner has earned, with what it counts.
const Stat: React.FC<{ icon: React.ReactNode, value: string, label: string }> = ({ icon, value, label }) => (
    <li className='flex items-center gap-2 rounded-2xl border-2 border-slate-200 bg-white px-3 py-1.5 shadow-sm'>
        {icon}
        <span className='text-left leading-tight'>
            <span className='block text-base font-bold text-slate-950'>{value}</span>
            <span className='block text-[11px] font-medium uppercase tracking-wide text-slate-500'>{label}</span>
        </span>
    </li>
)

// The beginner path: every lesson in order on one trail, with what the learner earned so far.
const LearnPage: React.FC = () => {
    usePageTitle('Lessons')
    const { isDesktop } = useResponsive()
    const { progress, stats } = useProgress()
    const rootRef = useRef<HTMLDivElement>(null)
    const { hash } = useLocation()
    // A step's own way out names the step in the address: the list opens with that step in the
    // middle. It comes before the place a return finds again, which wins.
    useLayoutEffect(() => {
        const root = rootRef.current
        const step = hash.length > 1 ? root?.querySelector(`[data-step="${CSS.escape(decodeURIComponent(hash.slice(1)))}"]`) : null
        if (!root || !step) return
        const place = step.getBoundingClientRect()
        root.scrollTop += place.top - root.getBoundingClientRect().top - (root.clientHeight - place.height) / 2
    }, [hash])
    useScrollPlace(rootRef)
    const sizes = isDesktop ? WIDE : NARROW
    // What to do next on the path: a lesson, a reading, a puzzle, a bug hunt or a project. undefined when all is done.
    const nextStep = getNextStep(progress)
    const done = countDone(progress)
    const hasStarted = PATH_STEPS.some(step => progress[step.id]?.done)
    const isAllDone = done === LESSONS.length
    const streak = getStreak(stats, getDay())
    // Practice: the questions that wait today, and whether there is anything to ask at all.
    const [review] = useState(readReview)
    const ready = countReady(review, progress, getDay())
    const canPractice = pickSession(review, progress, getDay(), 1).length > 0
    // The trail is walked as far as the last lesson that is done, or the lesson to do next.
    const lessonIds = LESSONS.map(lesson => lesson.id)
    const reached = Math.max(LESSONS.map(lesson => !!progress[lesson.id]?.done).lastIndexOf(true), nextStep ? lessonIds.indexOf(nextStep.id) : -1) + 1
    const lastLesson = LESSONS[LESSONS.length - 1]
    const goOn = nextStep?.kind === 'lesson' ? `lesson ${lessonIds.indexOf(nextStep.id) + 1}` : nextStep?.kind === 'read' ? 'the reading' : nextStep?.kind === 'puzzle' ? 'the puzzle' : nextStep?.kind === 'bug' ? 'the bug hunt' : 'the project'

    const path = layoutPath(sizes)
    const points: TrailPoint[] = path.stops.map(({ index, top }) => ({
        x: sizes.column / 2 + SWING[index % SWING.length] * sizes.swing,
        y: top + sizes.row / 2,
    }))

    // The lessons come in one after another, and the next one to do keeps a slow pulse.
    useEffect(() => {
        if (isMotionReduced()) return
        // Back at a place down the path, the lessons are there at once: the ones near the end
        // would come in seconds after the first.
        const root = rootRef.current
        const isBack = (root?.scrollTop ?? 0) > 0
        // Only what is on the first screen comes in, from the top down. One after another down
        // the whole path, the headings and extras of every unit came before the first lesson:
        // its card, the one that says "Start here", showed three seconds late.
        const pickShown = (selector: string) => {
            const bottom = root?.getBoundingClientRect().bottom ?? 0
            return [...(root?.querySelectorAll<HTMLElement>(selector) ?? [])]
                .map(element => ({ element, top: element.getBoundingClientRect().top }))
                .filter(item => item.top < bottom)
                .sort((one, other) => one.top - other.top)
                .map(item => item.element)
        }
        const context = gsap.context(() => {
            if (!isBack) {
                const stops = pickShown('[data-stop]')
                const cards = pickShown('[data-card]')
                gsap.from('[data-hero]', { y: 16, opacity: 0, duration: 0.5, ease: 'power2.out', stagger: 0.08 })
                if (stops.length > 0) gsap.from(stops, { scale: 0, duration: 0.5, ease: 'back.out(2.2)', stagger: 0.07, delay: 0.25 })
                if (cards.length > 0) gsap.from(cards, { y: 18, opacity: 0, duration: 0.45, ease: 'power2.out', stagger: 0.07, delay: 0.3 })
            }
            const pulse = rootRef.current?.querySelector('[data-pulse]')
            if (pulse) gsap.to(pulse, { scale: 1.55, opacity: 0, duration: 1.5, ease: 'power1.out', repeat: -1, delay: 1.2 })
        }, rootRef)
        return () => context.revert()
    }, [isDesktop])

    const playground = (
        <Button asChild variant='outline' size='sm'>
            <Link to='/'>
                <CodeIcon aria-hidden='true' />
                Playground
            </Link>
        </Button>
    )

    // On a wide screen the header's own menu has the Playground link.
    return (
        <MainLayout headerActions={isDesktop ? <></> : playground}>
            <div ref={rootRef} className='h-full overflow-y-auto bg-slate-100 bg-[radial-gradient(circle,#cbd5e1_1px,transparent_1.5px)] bg-size-[28px_28px]'>
                <main className='mx-auto max-w-4xl px-4 pb-16 pt-8 lg:pt-12'>
                    <div className='flex flex-col items-center text-center'>
                        <div data-hero=''><Coach mood='happy' className='size-20 lg:size-24' /></div>
                        <h1 data-hero='' className='mt-4 text-3xl font-bold tracking-tight text-slate-950 lg:text-5xl'>
                            Learn JavaScript by watching it run
                        </h1>
                        <p data-hero='' className='mt-3 max-w-xl text-base leading-relaxed text-slate-600 lg:text-lg'>
                            {LESSONS.length} short lessons in {UNITS.length} units, from your first line of code to a function that calls itself.
                            You say what the code will do. Then you watch the computer do it, one small step at a time.
                        </p>
                        <div data-hero='' className='mt-6 flex flex-col items-center gap-3'>
                            <Button asChild className='h-12 rounded-xl bg-blue-700 px-6 text-base font-semibold text-white hover:bg-blue-800'>
                                <Link to={nextStep?.to ?? `/learn/${lastLesson.id}`}>
                                    <PlayIcon aria-hidden='true' fill='currentColor' />
                                    {!nextStep ? 'Watch the last lesson again' : hasStarted ? `Go on with ${goOn}` : 'Start lesson 1'}
                                </Link>
                            </Button>
                            {hasStarted ? (
                                <ul aria-label='What you earned so far' className='flex flex-wrap justify-center gap-2'>
                                    <Stat
                                        icon={<FlameIcon aria-hidden='true' className={cn('size-6', streak > 0 ? 'fill-orange-400 text-orange-500' : 'fill-slate-200 text-slate-300')} />}
                                        value={String(streak)}
                                        label={streak === 1 ? 'Day in a row' : 'Days in a row'}
                                    />
                                    <Stat icon={<ZapIcon aria-hidden='true' className='size-6 fill-amber-400 text-amber-500' />} value={String(stats.xp)} label='XP' />
                                    <Stat
                                        icon={<StarIcon aria-hidden='true' className='size-6 fill-amber-400 text-amber-500' />}
                                        value={`${countAllStars(progress)} / ${LESSONS.length * STARS_PER_LESSON}`}
                                        label='Stars'
                                    />
                                </ul>
                            ) : (
                                <p className='text-sm text-slate-500'>No experience needed. Your progress is kept on this device.</p>
                            )}
                            <Link to='/learn/words' className='inline-flex items-center gap-1.5 rounded-sm text-sm text-slate-600 underline underline-offset-2 outline-none hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-blue-300'>
                                <BookAIcon aria-hidden='true' className='size-4' />
                                Words programmers use
                            </Link>
                        </div>
                    </div>

                    {canPractice && (
                        <div data-hero='' className='mx-auto mt-6 flex max-w-lg items-center gap-3 rounded-2xl border-2 border-amber-300 bg-amber-50 p-3 text-left shadow-sm sm:p-4'>
                            <span className='hidden size-11 shrink-0 items-center justify-center rounded-full bg-amber-400 text-slate-950 sm:flex'>
                                <DumbbellIcon aria-hidden='true' className='size-6' />
                            </span>
                            <div className='min-w-0 flex-1'>
                                <h2 className='text-base font-bold leading-tight tracking-tight text-slate-950'>
                                    {ready > 0 ? `${ready} ${ready === 1 ? 'question is' : 'questions are'} ready for practice` : 'Nothing to practice today'}
                                </h2>
                                <p className='mt-0.5 text-sm leading-snug text-slate-700'>
                                    {ready > 0
                                        ? `Questions of your lessons come back, so you keep what you learned.${ready > SESSION_SIZE ? ` ${SESSION_SIZE} at a time.` : ''}`
                                        : 'Your questions come back in a few days. You can still practice now.'}
                                </p>
                            </div>
                            <Button asChild className={cn('h-10 shrink-0 rounded-xl px-4 font-semibold', ready > 0 ? 'bg-amber-500 text-slate-950 hover:bg-amber-400' : 'border-2 border-amber-300 bg-white text-slate-800 hover:bg-amber-100')}>
                                <Link to='/learn/practice'>Practice</Link>
                            </Button>
                        </div>
                    )}

                    <ol className='relative mt-8' style={{ height: path.height }}>
                        <li aria-hidden='true' className='absolute top-0 lg:left-1/2 lg:-translate-x-1/2' style={{ width: sizes.column }}>
                            <PathTrail points={points} reached={reached} width={sizes.column} height={path.height} />
                        </li>
                        {path.heads.map(({ unit, number, top }) => {
                            const unitDone = unit.lessons.filter(lesson => progress[lesson.id]?.done).length
                            const isUnitDone = unitDone === unit.lessons.length
                            return (
                                <li key={unit.id} className='absolute left-0 right-0 flex items-center justify-center' style={{ top, height: sizes.head }}>
                                    {/* The trail goes on behind the heading. */}
                                    <div data-card='' className='relative z-20 flex w-full max-w-lg items-center gap-3 rounded-2xl bg-slate-900 px-4 py-3 text-left shadow-md'>
                                        <div className='min-w-0 flex-1'>
                                            <p className='text-[11px] font-semibold uppercase tracking-wide text-blue-300'>Unit {number}</p>
                                            <h2 className='text-lg font-bold leading-tight tracking-tight text-white'>{unit.title}</h2>
                                            <p className='mt-0.5 text-sm leading-snug text-slate-300'>{unit.summary}</p>
                                        </div>
                                        <p
                                            aria-label={`${unitDone} of ${unit.lessons.length} lessons done`}
                                            className={cn('flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold', isUnitDone ? 'bg-emerald-500 text-white' : 'bg-white/10 text-slate-200')}
                                        >
                                            {isUnitDone && <CheckIcon aria-hidden='true' className='size-3.5' strokeWidth={3} />}
                                            {unitDone} / {unit.lessons.length}
                                        </p>
                                    </div>
                                </li>
                            )
                        })}
                        {path.extras.map(({ id, title, to, label, blurb, icon: Icon, top }) => {
                            const isSolved = !!progress[id]?.done
                            const isNext = id === nextStep?.id
                            return (
                                <li key={id} data-step={id} className='absolute left-0 right-0 flex items-center justify-center' style={{ top, height: sizes.extra }}>
                                    {/* The card comes in on the wrapper: the link has a transition of its own. */}
                                    <div data-card='' className='relative z-20 w-full max-w-lg'>
                                        <Link
                                            to={to}
                                            aria-label={`${label}: ${title}. ${blurb}${isSolved ? ' Solved.' : ''}`}
                                            className={cn(
                                                'group flex items-center gap-3 rounded-2xl border-2 border-dashed bg-white px-4 py-3 text-left shadow-sm outline-none transition-all duration-200 hover:-translate-y-1 hover:border-amber-500 hover:shadow-lg focus-visible:border-amber-500 focus-visible:ring-4 focus-visible:ring-amber-200',
                                                isSolved ? 'border-emerald-400' : 'border-amber-400',
                                                isNext && 'border-solid border-amber-500',
                                            )}
                                        >
                                            <span className={cn('flex size-11 shrink-0 items-center justify-center rounded-full', isSolved ? 'bg-emerald-500 text-white' : 'bg-amber-400 text-slate-950')}>
                                                {isSolved ? <CheckIcon aria-hidden='true' className='size-6' strokeWidth={3} /> : <Icon aria-hidden='true' className='size-6' />}
                                            </span>
                                            <span className='min-w-0 flex-1'>
                                                <span className='block text-[11px] font-semibold uppercase tracking-wide text-amber-700'>{label}</span>
                                                <span className='block text-lg font-bold leading-tight tracking-tight text-slate-950'>{title}</span>
                                                <span className='mt-0.5 block text-sm leading-snug text-slate-600'>{blurb}</span>
                                            </span>
                                            {isNext
                                                ? <span className='shrink-0 rounded-full bg-amber-500 px-2.5 py-0.5 text-xs font-semibold text-slate-950'>Next</span>
                                                : <ArrowRightIcon aria-hidden='true' className='size-5 shrink-0 text-amber-600 transition-transform group-hover:translate-x-1' />}
                                        </Link>
                                    </div>
                                </li>
                            )
                        })}
                        {path.stops.map(({ lesson, index, top }) => {
                            const lessonProgress = progress[lesson.id]
                            const isDone = !!lessonProgress?.done
                            const isNext = lesson.id === nextStep?.id
                            const isLeft = isDesktop && index % 2 === 1
                            return (
                                <li
                                    key={lesson.id}
                                    data-step={lesson.id}
                                    className='absolute left-0 right-0'
                                    style={{ top, height: sizes.row }}
                                >
                                    <div
                                        data-stop=''
                                        className='absolute z-10 -translate-x-1/2 -translate-y-1/2 lg:left-[calc(50%+var(--swing))]'
                                        style={{ top: sizes.row / 2, left: isDesktop ? undefined : points[index].x, '--swing': `${points[index].x - sizes.column / 2}px` } as React.CSSProperties}
                                    >
                                        {isNext && <span data-pulse='' className='absolute inset-0 rounded-full bg-blue-500/50' />}
                                        <span
                                            className={cn(
                                                'relative flex size-12 items-center justify-center rounded-full border-4 text-lg font-bold shadow-sm lg:size-14',
                                                isDone && 'border-blue-700 bg-blue-700 text-white',
                                                isNext && 'border-blue-600 bg-white text-blue-700',
                                                !isDone && !isNext && 'border-slate-300 bg-white text-slate-500',
                                            )}
                                        >
                                            {isDone ? <CheckIcon aria-hidden='true' className='size-6' strokeWidth={3} /> : index + 1}
                                        </span>
                                    </div>

                                    <div
                                        data-card=''
                                        className={cn(
                                            'absolute top-1/2 -translate-y-1/2',
                                            isDesktop ? 'w-[calc(50%-150px)]' : 'right-0',
                                            isDesktop && (isLeft ? 'left-0' : 'right-0'),
                                        )}
                                        style={isDesktop ? undefined : { left: sizes.column + 8 }}
                                    >
                                        <Link
                                            to={`/learn/${lesson.id}`}
                                            aria-label={`Lesson ${index + 1}: ${lesson.title}. ${lesson.summary}${isDone ? ' Done.' : ''}`}
                                            className={cn(
                                                'group block rounded-2xl border-2 bg-white p-4 shadow-sm outline-none transition-all duration-200 hover:-translate-y-1 hover:border-blue-500 hover:shadow-lg focus-visible:border-blue-500 focus-visible:ring-4 focus-visible:ring-blue-200',
                                                isNext ? 'border-blue-600' : 'border-slate-200',
                                            )}
                                        >
                                            <div className='flex items-center justify-between gap-2'>
                                                <p className='text-xs font-semibold uppercase tracking-wide text-blue-700'>Lesson {index + 1}</p>
                                                {isNext && !isDone
                                                    ? <span className='rounded-full bg-blue-700 px-2.5 py-0.5 text-xs font-semibold text-white'>{hasStarted ? 'Next' : 'Start here'}</span>
                                                    : <Stars progress={lessonProgress} />}
                                            </div>
                                            <h3 className='mt-1 flex items-center gap-1 text-lg font-bold leading-tight tracking-tight text-slate-950'>
                                                {lesson.title}
                                                <ArrowRightIcon aria-hidden='true' className='size-4 shrink-0 -translate-x-1 text-blue-700 opacity-0 transition-all group-hover:translate-x-0 group-hover:opacity-100' />
                                            </h3>
                                            <p className='mt-1 text-sm leading-snug text-slate-600'>{lesson.summary}</p>
                                            <p className='mt-2.5 flex flex-wrap gap-1.5'>
                                                {lesson.words.map(word => (
                                                    <code key={word} className='rounded-md bg-slate-100 px-1.5 py-0.5 font-code text-xs font-medium text-slate-700'>{word}</code>
                                                ))}
                                            </p>
                                        </Link>
                                    </div>
                                </li>
                            )
                        })}
                    </ol>

                    <div className='mx-auto mt-6 max-w-xl rounded-2xl border-2 border-dashed border-slate-300 bg-white/70 p-5 text-center'>
                        <h2 className='text-lg font-bold tracking-tight text-slate-950'>{isAllDone ? 'You finished the path!' : 'Want to try your own code?'}</h2>
                        <p className='mt-1 text-sm leading-relaxed text-slate-600'>
                            In the playground you write any code you like and watch it run the same way.
                        </p>
                        <div className='mt-3 flex flex-wrap justify-center gap-2'>
                            <Button asChild variant='outline'>
                                <Link to='/'>
                                    <CodeIcon aria-hidden='true' />
                                    Open the playground
                                </Link>
                            </Button>
                            <Button asChild variant='outline'>
                                <Link to='/learn/next'>
                                    What comes after the path
                                    <ArrowRightIcon aria-hidden='true' />
                                </Link>
                            </Button>
                        </div>
                    </div>
                </main>
            </div>
        </MainLayout>
    )
}

export default LearnPage
