import React, { useEffect, useRef } from 'react'
import { Link } from 'react-router'
import gsap from 'gsap'
import { ArrowLeftIcon, ArrowRightIcon, PauseIcon, PlayIcon, XIcon, ZapIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Kbd } from '@/components/ui/kbd'
import { isMotionReduced } from '@/components/stage/motion'
import BeatBar from '@/components/learn/BeatBar'
import Coach, { CoachMood } from '@/components/learn/Coach'
import Feedback from '@/components/learn/Feedback'
import QuestionCard from '@/components/learn/QuestionCard'
import Recap from '@/components/learn/Recap'
import RichText from '@/components/learn/RichText'
import Stars from '@/components/learn/Stars'
import YourTurn from '@/components/learn/YourTurn'
import { throwConfetti } from '@/components/learn/confetti'
import { useCoachVoice } from '@/containers/learn/useCoachVoice'
import { LessonRun } from '@/containers/learn/useLessonRun'
import { LESSONS, getLessonNumber } from '@/lessons/lessons'
import { PRACTICE_LINE, TRY_LINE } from '@/lessons/lines'
import { countStars } from '@/lessons/progress'
import VoiceButton from '@/voice/VoiceButton'

type LessonPanelProps = {
    run: LessonRun
    // on a narrow screen the panel is a low card between the canvas and the player
    isCompact: boolean
}

const BUTTON = 'h-11 w-full rounded-xl text-base font-semibold focus-visible:ring-2 focus-visible:ring-offset-2'
const BLUE = 'bg-blue-700 text-white hover:bg-blue-800 focus-visible:ring-blue-300'
const GREEN = 'bg-emerald-600 text-white hover:bg-emerald-700 focus-visible:ring-emerald-300'
const RED = 'bg-rose-600 text-white hover:bg-rose-700 focus-visible:ring-rose-300'
const QUIET = 'border-2 border-slate-200 bg-white text-slate-700 hover:bg-slate-50 focus-visible:ring-blue-300'

const getMood = (run: LessonRun): CoachMood => {
    if (run.phase === 'try') return run.tryState.status === 'reached' ? 'happy' : run.tryState.status === 'broken' ? 'oops' : 'thinking'
    if (run.isAtEnd) return 'happy'
    if (!run.beat.question) return 'idle'
    if (run.isQuestionOpen) return 'thinking'
    const answer = run.answers[run.beatIndex]
    if (!answer) return 'idle'
    return answer.isRight ? 'happy' : 'oops'
}

// The lesson beside the canvas: the coach says what to watch and asks what will happen. The
// learner picks, checks, hears how it went, and goes on. At the end the code is theirs.
const LessonPanel: React.FC<LessonPanelProps> = ({ run, isCompact }) => {
    const { lesson, phase, beat, beatIndex, isReady, isAtEnd, isPlaying, isQuestionOpen, asked } = run
    const number = getLessonNumber(lesson.id)
    const next = LESSONS[number]
    const bubbleRef = useRef<HTMLDivElement>(null)
    const primaryRef = useRef<HTMLButtonElement>(null)
    const starsRef = useRef<HTMLDivElement>(null)
    const bodyRef = useRef<HTMLDivElement>(null)
    const xpRef = useRef<HTMLSpanElement>(null)
    const answer = phase === 'watch' && beat.question ? run.answers[beatIndex] : undefined
    const hasQuestion = phase === 'watch' && !!beat.question && !!asked && (isQuestionOpen || !!answer)
    const mood = getMood(run)
    // On a small screen the coach talks first, and the question comes at the next press.
    const isBeforeAsk = isQuestionOpen && !run.isAskShown
    const said = phase === 'try' ? TRY_LINE : run.isPracticing && isQuestionOpen ? PRACTICE_LINE : beat.say
    const coachVoice = useCoachVoice(run, said)

    // What the coach says slides in when it changes.
    useEffect(() => {
        if (!bubbleRef.current || isMotionReduced()) return
        gsap.fromTo(bubbleRef.current, { x: -10, opacity: 0 }, { x: 0, opacity: 1, duration: 0.35, ease: 'power2.out' })
    }, [said])

    // A new part is read from its top.
    useEffect(() => {
        bodyRef.current?.scrollTo({ top: 0 })
    }, [beatIndex, phase, isAtEnd, answer])

    // After a check the keyboard is on the button that goes on.
    useEffect(() => {
        if (answer) primaryRef.current?.focus({ preventScroll: true })
    }, [answer])

    // A new star is a small party.
    const stars = countStars(run.progress)
    const shownStarsRef = useRef(stars)
    useEffect(() => {
        if (stars > shownStarsRef.current) throwConfetti(starsRef.current)
        shownStarsRef.current = stars
    }, [stars])

    // New points make their counter jump.
    useEffect(() => {
        if (!xpRef.current || run.earnedXp === 0 || isMotionReduced()) return
        gsap.fromTo(xpRef.current, { scale: 1 }, { scale: 1.25, duration: 0.16, ease: 'power2.out', yoyo: true, repeat: 1 })
    }, [run.earnedXp])

    const hasReached = phase === 'try' && (run.tryState.status === 'reached' || !!run.progress?.turn)
    const nextStyle = cn(BUTTON, phase === 'watch' || hasReached ? BLUE : QUIET)
    const nextLink = next
        ? <Button asChild className={nextStyle}><Link to={`/learn/${next.id}`}><span className='truncate'>Next: {next.title}</span><ArrowRightIcon aria-hidden='true' /></Link></Button>
        : <Button asChild className={nextStyle}><Link to='/learn'>You finished the path!<ArrowRightIcon aria-hidden='true' /></Link></Button>

    const enterKey = !isCompact && <Kbd className='ml-1 bg-white/20 text-white'>Enter</Kbd>

    const getPrimary = () => {
        if (phase === 'try' || isAtEnd) return nextLink
        if (!isReady) return <Button disabled className={cn(BUTTON, BLUE)}>Getting ready…</Button>
        if (isBeforeAsk) return <Button ref={primaryRef} onClick={run.proceed} className={cn(BUTTON, BLUE)}>Continue{enterKey}</Button>
        if (isQuestionOpen) {
            return (
                <Button ref={primaryRef} onClick={run.check} disabled={!run.canCheck} className={cn(BUTTON, BLUE, 'disabled:bg-slate-200 disabled:text-slate-500 disabled:opacity-100')}>
                    Check
                    {run.canCheck && enterKey}
                </Button>
            )
        }
        if (isPlaying) {
            return <Button ref={primaryRef} onClick={run.proceed} className={cn(BUTTON, BLUE)}><PauseIcon aria-hidden='true' fill='currentColor' />Pause</Button>
        }
        return (
            <Button ref={primaryRef} onClick={run.proceed} className={cn(BUTTON, answer ? answer.isRight ? GREEN : RED : BLUE)}>
                {!answer && <PlayIcon aria-hidden='true' fill='currentColor' />}
                {beatIndex === 0 ? 'Start' : 'Continue'}
                {enterKey}
            </Button>
        )
    }

    const feedback = answer && beat.question && asked && (
        <Feedback
            key={beatIndex}
            answer={answer}
            truthText={asked.truthText}
            why={beat.question.why}
            combo={run.combo}
            isCompact={isCompact}
        />
    )

    const talk = (
        <div className='flex items-start gap-2.5 sm:gap-3'>
            <Coach mood={mood} spokenKey={said} isTalking={coachVoice.isTalking} className={isCompact ? 'size-9' : 'size-14'} />
            <div
                ref={bubbleRef}
                className={cn('relative min-w-0 flex-1 rounded-2xl rounded-tl-sm bg-slate-100 text-slate-700', isCompact ? 'py-1.5 pl-3 pr-10 text-sm leading-snug' : 'py-3 pl-4 pr-11 text-[15px] leading-relaxed')}
            >
                <div aria-live='polite'><RichText text={said} /></div>
                {/* Hear the coach: the first press turns the voice on, the next ones say the line again. */}
                <VoiceButton look='bubble' onReplay={coachVoice.replay} className='absolute right-1.5 top-1.5' />
            </div>
        </div>
    )

    const question = hasQuestion && beat.question && asked && (
        <QuestionCard
            key={beatIndex}
            question={beat.question}
            asked={asked}
            pick={run.pick}
            answer={answer}
            nudges={run.nudges}
            isCompact={isCompact}
            onPick={run.changePick}
            onSkip={run.skipQuestion}
            onBack={isCompact && !run.isPracticing ? run.showTalk : undefined}
        />
    )

    const body = (
        <div className='space-y-3'>
            {/* On a narrow screen what came back from a check takes the place of the question. */}
            {isCompact
                ? feedback || (phase === 'watch' && (isQuestionOpen && !isBeforeAsk ? question : talk))
                : <>{talk}{question}</>}
            {phase === 'watch' && isAtEnd && <Recap run={run} streak={run.streak} />}
            {phase === 'try' && <YourTurn lesson={lesson} draft={run.draft} tryState={run.tryState} isCompact={isCompact} onChange={run.changeDraft} />}
        </div>
    )

    const backToLesson = phase === 'try' && (
        <button type='button' onClick={run.stopTry} className='inline-flex shrink-0 items-center gap-1.5 rounded-sm text-xs text-slate-500 outline-none hover:text-slate-800 focus-visible:ring-2 focus-visible:ring-blue-300'>
            <ArrowLeftIcon aria-hidden='true' className='size-3.5' />
            Back to the lesson
        </button>
    )

    const bar = <BeatBar beats={lesson.beats} beatIndex={beatIndex} answers={run.answers} isDisabled={!isReady || phase === 'try'} onJump={run.jumpTo} />

    const points = (
        <span ref={xpRef} role='img' aria-label={`${run.earnedXp} points in this lesson`} className='inline-flex items-center gap-0.5 text-xs font-bold text-amber-700'>
            <ZapIcon aria-hidden='true' className='size-3.5 fill-amber-400 text-amber-500' />
            {run.earnedXp}
        </span>
    )

    if (isCompact) {
        return (
            // The card is as tall as what it says, so the canvas above it gets all the room that
            // is left. It never takes much more than half of the screen: longer things scroll.
            <section aria-label={`Lesson ${number}: ${lesson.title}`} className='flex max-h-[56dvh] shrink-0 flex-col border-t border-slate-200 bg-white'>
                <div className='flex items-center gap-2.5 pl-1 pr-3 pt-1'>
                    <Link to='/learn' aria-label='Leave the lesson: all lessons' className='flex size-9 shrink-0 items-center justify-center rounded-full text-slate-500 outline-none hover:bg-slate-100 hover:text-slate-800 focus-visible:ring-2 focus-visible:ring-blue-300'>
                        <XIcon aria-hidden='true' className='size-5' />
                    </Link>
                    {phase === 'watch' ? bar : <>{backToLesson}<span className='flex-1' /></>}
                    {points}
                    <div ref={starsRef} className='shrink-0'><Stars progress={run.progress} /></div>
                </div>
                <div ref={bodyRef} className='min-h-0 flex-1 overflow-y-auto px-3 pb-2 pt-1'>{body}</div>
                {(phase === 'watch' || hasReached) && <div className='px-3 pb-2'>{getPrimary()}</div>}
            </section>
        )
    }

    return (
        <section aria-label={`Lesson ${number}: ${lesson.title}`} className='flex h-full flex-col border-r border-slate-200 bg-white'>
            <header className='border-b border-slate-200 px-5 pb-3 pt-4'>
                <div className='flex items-center justify-between gap-3'>
                    <p className='text-xs font-semibold uppercase tracking-wide text-blue-700'>
                        Lesson {number} of {LESSONS.length}
                        {run.isPracticing && <span className='ml-2 rounded-full bg-rose-100 px-2 py-0.5 normal-case tracking-normal text-rose-700'>Practice</span>}
                    </p>
                    <div className='flex items-center gap-3'>
                        {points}
                        <div ref={starsRef}><Stars progress={run.progress} /></div>
                    </div>
                </div>
                <h1 className='mt-1 text-xl font-bold tracking-tight text-slate-950'>{lesson.title}</h1>
                <div className='mt-2 flex min-h-6 items-center'>{phase === 'watch' ? bar : backToLesson}</div>
            </header>
            <div ref={bodyRef} className='min-h-0 flex-1 overflow-y-auto px-5 py-5'>{body}</div>
            <footer className='space-y-3 border-t border-slate-200 px-5 py-4'>
                {feedback}
                {getPrimary()}
                {phase === 'watch' && !isAtEnd && !feedback && (
                    <p className='flex items-center justify-center gap-1.5 text-xs text-slate-500'>
                        <Kbd>←</Kbd><Kbd>→</Kbd> one small step at a time
                    </p>
                )}
            </footer>
        </section>
    )
}

export default LessonPanel
