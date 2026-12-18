import React, { useEffect, useRef } from 'react'
import { Link } from 'react-router'
import gsap from 'gsap'
import { ArrowLeftIcon, ArrowRightIcon, PauseIcon, PlayIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Kbd } from '@/components/ui/kbd'
import { isMotionReduced } from '@/components/stage/motion'
import BeatDots from '@/components/learn/BeatDots'
import Coach, { CoachMood } from '@/components/learn/Coach'
import QuestionCard from '@/components/learn/QuestionCard'
import Recap from '@/components/learn/Recap'
import RichText from '@/components/learn/RichText'
import Stars from '@/components/learn/Stars'
import YourTurn from '@/components/learn/YourTurn'
import { throwConfetti } from '@/components/learn/confetti'
import { useCoachVoice } from '@/containers/learn/useCoachVoice'
import { LessonRun } from '@/containers/learn/useLessonRun'
import { LESSONS, getLessonNumber } from '@/lessons/lessons'
import { countStars } from '@/lessons/progress'
import VoiceButton from '@/voice/VoiceButton'

type LessonPanelProps = {
    run: LessonRun
    // on a narrow screen the panel is a low card between the canvas and the player
    isCompact: boolean
}

const PRIMARY = 'h-11 w-full rounded-xl bg-blue-700 text-base font-semibold text-white hover:bg-blue-800 focus-visible:ring-2 focus-visible:ring-blue-300 focus-visible:ring-offset-2'

const getMood = (run: LessonRun): CoachMood => {
    if (run.phase === 'try') return run.tryState.status === 'reached' ? 'happy' : run.tryState.status === 'broken' ? 'oops' : 'thinking'
    if (run.isAtEnd) return 'happy'
    const { question } = run.beat
    if (!question) return 'idle'
    if (run.isQuestionOpen) return 'thinking'
    const picked = run.answers[run.beatIndex]
    if (picked === undefined) return 'idle'
    return picked === question.answer ? 'happy' : 'oops'
}

// The lesson beside the canvas: the coach says what to watch, asks what will happen, and at
// the end hands the code over to the learner.
const LessonPanel: React.FC<LessonPanelProps> = ({ run, isCompact }) => {
    const { lesson, phase, beat, beatIndex, isReady, isAtEnd, isPlaying, isQuestionOpen } = run
    const number = getLessonNumber(lesson.id)
    const next = LESSONS[number]
    const bubbleRef = useRef<HTMLDivElement>(null)
    const primaryRef = useRef<HTMLButtonElement>(null)
    const starsRef = useRef<HTMLDivElement>(null)
    const bodyRef = useRef<HTMLDivElement>(null)
    const picked = run.answers[beatIndex]
    const mood = getMood(run)
    const said = phase === 'try' ? 'Now you are the programmer. Change the code and I will run it for you.' : beat.say
    const coachVoice = useCoachVoice(run, said)

    // What the coach says slides in when it changes.
    useEffect(() => {
        if (!bubbleRef.current || isMotionReduced()) return
        gsap.fromTo(bubbleRef.current, { x: -10, opacity: 0 }, { x: 0, opacity: 1, duration: 0.35, ease: 'power2.out' })
    }, [said])

    // A new part is read from its top.
    useEffect(() => {
        bodyRef.current?.scrollTo({ top: 0 })
    }, [beatIndex, phase, isAtEnd])

    // After an answer the keyboard is on the button that goes on.
    useEffect(() => {
        if (picked !== undefined) primaryRef.current?.focus({ preventScroll: true })
    }, [picked])

    // A new star is a small party.
    const stars = countStars(run.progress)
    const shownStarsRef = useRef(stars)
    useEffect(() => {
        if (stars > shownStarsRef.current) throwConfetti(starsRef.current)
        shownStarsRef.current = stars
    }, [stars])

    const nextLink = next
        ? <Button asChild className={PRIMARY}><Link to={`/learn/${next.id}`}><span className='truncate'>Next: {next.title}</span><ArrowRightIcon aria-hidden='true' /></Link></Button>
        : <Button asChild className={PRIMARY}><Link to='/learn'>You finished the path!<ArrowRightIcon aria-hidden='true' /></Link></Button>

    const primary = phase === 'try' || isAtEnd ? nextLink : (
        <Button ref={primaryRef} onClick={run.proceed} disabled={!isReady || isQuestionOpen} className={PRIMARY}>
            {!isReady && 'Getting ready…'}
            {isReady && isQuestionOpen && 'Pick an answer to go on'}
            {isReady && !isQuestionOpen && isPlaying && <><PauseIcon aria-hidden='true' fill='currentColor' />Pause</>}
            {isReady && !isQuestionOpen && !isPlaying && (
                <>
                    <PlayIcon aria-hidden='true' fill='currentColor' />
                    {beatIndex === 0 ? 'Start' : picked !== undefined ? 'Watch it happen' : 'Continue'}
                    {!isCompact && <Kbd className='ml-1 bg-white/20 text-white'>Enter</Kbd>}
                </>
            )}
        </Button>
    )

    const talk = (
        <div className='flex items-start gap-2.5 sm:gap-3'>
            <Coach mood={mood} spokenKey={said} isTalking={coachVoice.isTalking} className={isCompact ? 'size-10' : 'size-14'} />
            <div
                ref={bubbleRef}
                className={cn('relative min-w-0 flex-1 rounded-2xl rounded-tl-sm bg-slate-100 text-slate-700', isCompact ? 'py-2 pl-3 pr-10 text-sm leading-normal' : 'py-3 pl-4 pr-11 text-[15px] leading-relaxed')}
            >
                <div aria-live='polite'><RichText text={said} /></div>
                {/* Hear the coach: the first press turns the voice on, the next ones say the line again. */}
                <VoiceButton look='bubble' onReplay={coachVoice.replay} className='absolute right-1.5 top-1.5' />
            </div>
        </div>
    )

    const body = (
        <div className='space-y-3'>
            {talk}
            {phase === 'watch' && beat.question && (isQuestionOpen || picked !== undefined) && (
                <QuestionCard
                    key={beatIndex}
                    question={beat.question}
                    picked={picked}
                    nudges={run.nudges}
                    isCompact={isCompact}
                    onChoose={run.choose}
                    onSkip={run.skipQuestion}
                />
            )}
            {phase === 'watch' && isAtEnd && <Recap lesson={lesson} progress={run.progress} onStartTry={run.startTry} onRestart={run.restart} />}
            {phase === 'try' && <YourTurn lesson={lesson} draft={run.draft} tryState={run.tryState} onChange={run.changeDraft} />}
        </div>
    )

    const backToLesson = phase === 'try' && (
        <button type='button' onClick={run.stopTry} className='inline-flex items-center gap-1.5 rounded-sm text-xs text-slate-500 outline-none hover:text-slate-800 focus-visible:ring-2 focus-visible:ring-blue-300'>
            <ArrowLeftIcon aria-hidden='true' className='size-3.5' />
            Back to the lesson
        </button>
    )

    const dots = <BeatDots beats={lesson.beats} beatIndex={beatIndex} isDisabled={!isReady || phase === 'try'} onJump={run.jumpTo} />

    if (isCompact) {
        return (
            // The card keeps one height while the lesson is watched, so the canvas above it keeps its size.
            <section aria-label={`Lesson ${number}: ${lesson.title}`} className={cn('flex shrink-0 flex-col border-t border-slate-200 bg-white', phase === 'try' ? 'h-[40dvh] min-h-64' : 'h-[34dvh] min-h-64')}>
                <div className='flex items-center gap-2 px-3 pt-2'>
                    <p className='min-w-0 flex-1 truncate text-xs font-semibold text-slate-900'>
                        <span className='text-blue-700'>Lesson {number}</span> · {lesson.title}
                    </p>
                    {phase === 'watch' ? dots : backToLesson}
                    <div ref={starsRef}><Stars progress={run.progress} /></div>
                </div>
                <div ref={bodyRef} className='min-h-0 flex-1 overflow-y-auto px-3 py-2'>{body}</div>
                {/* An open question has its own buttons: the room goes to the canvas. */}
                {!(isReady && isQuestionOpen) && <div className='px-3 pb-2'>{primary}</div>}
            </section>
        )
    }

    return (
        <section aria-label={`Lesson ${number}: ${lesson.title}`} className='flex h-full flex-col border-r border-slate-200 bg-white'>
            <header className='border-b border-slate-200 px-5 pb-4 pt-4'>
                <div className='flex items-center justify-between'>
                    <p className='text-xs font-semibold uppercase tracking-wide text-blue-700'>Lesson {number} of {LESSONS.length}</p>
                    <div ref={starsRef}><Stars progress={run.progress} /></div>
                </div>
                <h1 className='mt-1 text-xl font-bold tracking-tight text-slate-950'>{lesson.title}</h1>
                <div className='mt-2 flex min-h-6 items-center'>{phase === 'watch' ? dots : backToLesson}</div>
            </header>
            <div ref={bodyRef} className='min-h-0 flex-1 overflow-y-auto px-5 py-5'>{body}</div>
            <footer className='border-t border-slate-200 px-5 py-4'>
                {primary}
                {phase === 'watch' && !isAtEnd && (
                    <p className='mt-3 flex items-center justify-center gap-1.5 text-xs text-slate-500'>
                        <Kbd>←</Kbd><Kbd>→</Kbd> one small step at a time
                    </p>
                )}
            </footer>
        </section>
    )
}

export default LessonPanel
