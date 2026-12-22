import React, { useEffect, useRef, useState } from 'react'
import { Link, Navigate } from 'react-router'
import { FlameIcon, MapIcon, RotateCcwIcon, TargetIcon, ZapIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import MainLayout from '@/layouts/MainLayout'
import RunMode from '@/containers/simulator/components/RunMode'
import { BLUE, BUTTON, QUIET } from '@/components/learn/buttons'
import Coach from '@/components/learn/Coach'
import LessonPlayer from '@/components/learn/LessonPlayer'
import PracticePanel from '@/components/learn/PracticePanel'
import { throwConfetti } from '@/components/learn/confetti'
import { SimulatorProvider } from '@/contexts/SimulatorContext'
import { usePageTitle } from '@/hooks/usePageTitle'
import { useResponsive } from '@/hooks/useResponsive'
import { usePracticeRound } from '@/containers/learn/usePracticeRound'
import { Progress, XP, getDay, getStreak, useProgress } from '@/lessons/progress'
import { ReviewItem, countReady, gradeAnswer, isReady, pickSession, readReview } from '@/lessons/review'

type RoomProps = {
    item: ReviewItem
    position: number
    total: number
    results: boolean[]
    combo: number
    xp: number
    earnedXp: number
    onAnswer: (isRight: boolean) => void
    onNext: () => void
}

const allLessons = (
    <Button asChild variant='outline' size='sm'>
        <Link to='/learn'>
            <MapIcon aria-hidden='true' />
            All lessons
        </Link>
    </Button>
)

// One question with its run: the same room as a lesson, with the practice card in it.
const PracticeRoom: React.FC<RoomProps> = ({ item, combo, onAnswer, ...panel }) => {
    const { isDesktop } = useResponsive()
    const round = usePracticeRound(item, combo, onAnswer)
    // Where the question is asked, the coach speaks: the voice does not read that step out.
    const quietSteps = round.from === undefined ? undefined : [round.from]
    const card = <PracticePanel round={round} combo={combo} isCompact={!isDesktop} {...panel} />

    if (!isDesktop) {
        // A program of a reading is asked before it runs. Until the answer, the player stays
        // away: the whole program has to fit above the question on a small phone.
        const isReading = item.kind === 'read' && !round.answer
        return (
            <main className='h-dvh'>
                <h1 className='sr-only'>Practice</h1>
                <RunMode quietSteps={quietSteps} player={isReading ? <></> : <LessonPlayer />} isTight>{card}</RunMode>
            </main>
        )
    }

    return (
        <MainLayout headerActions={allLessons}>
            <main className='flex h-full'>
                <div className='w-96 shrink-0'>{card}</div>
                <div className='min-w-0 flex-1'>
                    <RunMode quietSteps={quietSteps} />
                </div>
            </main>
        </MainLayout>
    )
}

const Stat: React.FC<{ icon: React.ReactNode, value: string, label: string }> = ({ icon, value, label }) => (
    <li className='flex flex-1 flex-col items-center rounded-xl border-2 border-slate-200 px-1 py-2 text-center'>
        <span className='flex items-center gap-1 text-base font-bold text-slate-950'>{icon}{value}</span>
        <span className='text-[11px] font-medium uppercase tracking-wide text-slate-500'>{label}</span>
    </li>
)

type EndProps = {
    results: boolean[]
    earnedXp: number
    streak: number
    // how many questions still wait today
    ready: number
    onAgain: () => void
}

// The end of a practice: how it went, and what comes back when.
const PracticeEnd: React.FC<EndProps> = ({ results, earnedXp, streak, ready, onAgain }) => {
    const coachRef = useRef<HTMLDivElement>(null)
    const right = results.filter(Boolean).length
    const isAllRight = right === results.length

    useEffect(() => {
        if (isAllRight) throwConfetti(coachRef.current)
    }, [isAllRight])

    return (
        <MainLayout headerActions={allLessons}>
            <div className='h-full overflow-y-auto bg-slate-100 bg-[radial-gradient(circle,#cbd5e1_1px,transparent_1.5px)] bg-size-[28px_28px]'>
                <main className='mx-auto flex max-w-md flex-col items-center px-4 pb-16 pt-10 text-center'>
                    <div ref={coachRef}><Coach mood='happy' className='size-20' /></div>
                    <h1 className='mt-4 text-3xl font-bold tracking-tight text-slate-950'>{isAllRight ? 'All right!' : 'Practice done'}</h1>
                    <p className='mt-2 text-base leading-relaxed text-slate-600'>
                        {isAllRight
                            ? 'These questions come back in a few days, each one a bit later than the last time.'
                            : 'What went wrong comes back soon. What you knew comes back in a few days.'}
                    </p>
                    <ul aria-label='How this practice went' className='mt-5 flex w-full gap-2 rounded-2xl border border-slate-200 bg-white p-3'>
                        <Stat icon={<TargetIcon aria-hidden='true' className='size-4 text-emerald-600' />} value={`${right} / ${results.length}`} label='Right' />
                        <Stat icon={<ZapIcon aria-hidden='true' className='size-4 fill-amber-400 text-amber-500' />} value={`+${earnedXp}`} label='XP' />
                        <Stat icon={<FlameIcon aria-hidden='true' className='size-4 fill-orange-400 text-orange-500' />} value={String(streak)} label={streak === 1 ? 'Day' : 'Days in a row'} />
                    </ul>
                    <div className='mt-5 flex w-full flex-col gap-2'>
                        {ready > 0 && (
                            <Button onClick={onAgain} className={cn(BUTTON, BLUE)}>
                                <RotateCcwIcon aria-hidden='true' />
                                Practice more ({ready} ready)
                            </Button>
                        )}
                        <Button asChild className={cn(BUTTON, ready > 0 ? QUIET : BLUE)}>
                            <Link to='/learn'>Back to the path</Link>
                        </Button>
                    </div>
                </main>
            </div>
        </MainLayout>
    )
}

// What a practice asks, with the cards as they were when it started: they say which right
// answers count.
const startSession = (progress: Progress) => {
    const review = readReview()
    return { review, items: pickSession(review, progress, getDay()) }
}

// Practice: a few questions of earlier lessons and readings, the ones that went wrong or wait
// longest first. Every question gets a simulator of its own, with the program it is about.
const PracticePage: React.FC = () => {
    usePageTitle('Practice', 'Lessons')
    const { progress, stats, earnXp } = useProgress()
    const [session, setSession] = useState(() => startSession(progress))
    const [round, setRound] = useState(0)
    const [results, setResults] = useState<boolean[]>([])
    const [position, setPosition] = useState(0)
    const [combo, setCombo] = useState(0)
    const [earnedXp, setEarnedXp] = useState(0)
    const [isDone, setIsDone] = useState(false)
    const today = getDay()
    const item = session.items[position]

    if (!item) return <Navigate to='/learn' replace />

    // A right answer gives points when the question was due: there is nothing to win by
    // asking the same question over and over.
    const xp = isReady(session.review, item.key, today) ? XP.review : 0

    const handleAnswer = (isRight: boolean) => {
        gradeAnswer(item.key, isRight)
        setResults(now => [...now, isRight])
        setCombo(now => isRight ? now + 1 : 0)
        if (isRight && xp > 0) {
            earnXp(xp)
            setEarnedXp(now => now + xp)
        }
    }

    const handleNext = () => {
        if (position + 1 < session.items.length) {
            setPosition(position + 1)
            return
        }
        // a finished practice counts for the day, like a finished lesson
        earnXp(0, true)
        setIsDone(true)
    }

    const handleAgain = () => {
        setSession(startSession(progress))
        setRound(round + 1)
        setResults([])
        setPosition(0)
        setCombo(0)
        setEarnedXp(0)
        setIsDone(false)
    }

    if (isDone) {
        return (
            <PracticeEnd
                results={results}
                earnedXp={earnedXp}
                streak={getStreak(stats, today)}
                ready={countReady(readReview(), progress, today)}
                onAgain={handleAgain}
            />
        )
    }

    return (
        <SimulatorProvider key={`${round}:${position}`} mode='RUN'>
            <PracticeRoom
                item={item}
                position={position}
                total={session.items.length}
                results={results}
                combo={combo}
                xp={xp}
                earnedXp={earnedXp}
                onAnswer={handleAnswer}
                onNext={handleNext}
            />
        </SimulatorProvider>
    )
}

export default PracticePage
