import React, { useEffect, useRef } from 'react'
import { Link } from 'react-router'
import { useHotkeys } from 'react-hotkeys-hook'
import gsap from 'gsap'
import { ArrowRightIcon, PauseIcon, PlayIcon, XIcon, ZapIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Kbd } from '@/components/ui/kbd'
import { isMotionReduced } from '@/components/stage/motion'
import { BLUE, BUTTON, GREEN, QUIET, RED } from '@/components/learn/buttons'
import Coach from '@/components/learn/Coach'
import Feedback from '@/components/learn/Feedback'
import QuestionCard from '@/components/learn/QuestionCard'
import RichText from '@/components/learn/RichText'
import { PracticeRound } from '@/containers/learn/usePracticeRound'
import { getLessonNumber } from '@/lessons/lessons'
import { isOnControl } from '@/lib/keyboard'
import VoiceButton from '@/voice/VoiceButton'

type PracticePanelProps = {
    round: PracticeRound
    // which question of the practice this is, from 0, and how many there are
    position: number
    total: number
    // how the questions before this one went, and this one once it is answered
    results: boolean[]
    // right answers in a row
    combo: number
    // the points a right answer to this question gives
    xp: number
    // points earned in this practice
    earnedXp: number
    // on a narrow screen the panel is a low card between the canvas and the player
    isCompact: boolean
    onNext: () => void
}

// One question of practice beside the canvas: the coach asks a question of an earlier lesson
// or reading again, with the run standing where it was asked. The learner picks and checks, hears how it
// went, and can watch the computer show the answer before the next question.
const PracticePanel: React.FC<PracticePanelProps> = ({ round, position, total, results, combo, xp, earnedXp, isCompact, onNext }) => {
    const { item, question, asked, answer, isReady, isPlaying, hasWatched, isTipShown } = round
    const primaryRef = useRef<HTMLButtonElement>(null)
    const bubbleRef = useRef<HTMLDivElement>(null)
    const xpRef = useRef<HTMLSpanElement>(null)
    const isLast = position === total - 1
    // On a narrow screen the tip takes the place of the question, like in a lesson.
    const isOnTip = isCompact && isTipShown && !answer
    // On a narrow screen a program of a reading needs the room, as in the reading: until it is
    // answered, the question stands in the top row and the answers have no frame.
    const isBare = isCompact && item.kind === 'read' && !answer
    // After a wrong answer the run is the thing to see. After a right one, the next question.
    const isWatchFirst = !!answer && !answer.isRight && !hasWatched

    const proceed = () => {
        if (!isReady) return
        if (isOnTip) round.toggleTip()
        else if (!answer) round.check()
        else if (isWatchFirst) round.watch()
        else onNext()
    }

    // Enter or Space presses the big button. With an answer picked, Enter checks it even when
    // the keyboard is still on the answer. The exercises take the number keys themselves.
    useHotkeys('enter, space', event => {
        const isOnExercise = !!document.activeElement?.closest('[data-exercise]')
        if (isOnControl() && !(event.key === 'Enter' && round.canCheck && isOnExercise)) return
        event.preventDefault()
        proceed()
    }, [proceed, round.canCheck])

    useEffect(() => {
        if (!bubbleRef.current || isMotionReduced()) return
        gsap.fromTo(bubbleRef.current, { x: -10, opacity: 0 }, { x: 0, opacity: 1, duration: 0.35, ease: 'power2.out' })
    }, [round.said])

    // After a check the keyboard is on the button that goes on.
    useEffect(() => {
        if (answer) primaryRef.current?.focus({ preventScroll: true })
    }, [answer])

    useEffect(() => {
        if (!xpRef.current || earnedXp === 0 || isMotionReduced()) return
        gsap.fromTo(xpRef.current, { scale: 1 }, { scale: 1.25, duration: 0.16, ease: 'power2.out', yoyo: true, repeat: 1 })
    }, [earnedXp])

    const enterKey = !isCompact && <Kbd className='ml-1 bg-white/20 text-white'>Enter</Kbd>
    const watchLabel = isPlaying
        ? <><PauseIcon aria-hidden='true' fill='currentColor' />Pause</>
        : <><PlayIcon aria-hidden='true' fill='currentColor' />{hasWatched ? 'Watch again' : 'Watch it happen'}</>
    const nextLabel = <>{isLast ? 'See how it went' : 'Next question'}<ArrowRightIcon aria-hidden='true' /></>

    const getButtons = () => {
        if (!isReady) return <Button disabled className={cn(BUTTON, BLUE)}>Getting ready…</Button>
        if (isOnTip) return <Button ref={primaryRef} onClick={proceed} className={cn(BUTTON, BLUE)}>Back to the question</Button>
        if (!answer) {
            return (
                <Button ref={primaryRef} onClick={proceed} disabled={!round.canCheck} className={cn(BUTTON, BLUE, 'disabled:bg-slate-200 disabled:text-slate-500 disabled:opacity-100')}>
                    Check
                    {round.canCheck && enterKey}
                </Button>
            )
        }
        return (
            <div className='flex gap-2'>
                <Button onClick={isWatchFirst ? onNext : round.watch} className={cn(BUTTON, QUIET, 'w-auto shrink-0 px-3')}>
                    {isWatchFirst ? isLast ? 'Finish' : 'Skip' : watchLabel}
                </Button>
                <Button ref={primaryRef} onClick={proceed} className={cn(BUTTON, 'min-w-0 flex-1', isWatchFirst ? RED : answer.isRight ? GREEN : BLUE)}>
                    {isWatchFirst ? watchLabel : nextLabel}
                </Button>
            </div>
        )
    }

    const feedback = answer && asked && (
        <Feedback answer={answer} truthText={asked.truthText} isInWords={question.kind === 'choice' && question.inWords} why={question.why} combo={combo} isCompact={isCompact} xp={xp} />
    )

    const talk = (
        <div className='flex items-start gap-2.5 sm:gap-3'>
            <Coach
                mood={answer ? answer.isRight ? 'happy' : 'oops' : 'thinking'}
                spokenKey={round.said}
                isTalking={round.isTalking}
                className={isCompact ? 'size-9' : 'size-14'}
            />
            <div
                ref={bubbleRef}
                className={cn('relative min-w-0 flex-1 rounded-2xl rounded-tl-sm bg-slate-100 text-slate-700', isCompact ? 'py-1.5 pl-3 pr-10 text-sm leading-snug' : 'py-3 pl-4 pr-11 text-[15px] leading-relaxed')}
            >
                <div aria-live='polite'><RichText text={round.said} /></div>
                <VoiceButton look='bubble' onReplay={round.replay} className='absolute right-1.5 top-1.5' />
            </div>
        </div>
    )

    const source = (
        <p className='text-xs text-slate-500'>
            {item.kind === 'read' ? 'From the reading' : `From lesson ${getLessonNumber(item.lesson.id)}`}: <span className='font-semibold text-slate-700'>{(item.kind === 'read' ? item.reading : item.lesson).title}</span>
        </p>
    )

    const card = asked && (
        <QuestionCard
            question={question}
            asked={asked}
            pick={round.pick}
            answer={answer}
            nudges={round.nudges}
            isCompact={isCompact}
            isBare={isBare}
            onPick={round.changePick}
            onSkip={round.skip}
            onBack={round.hasTip ? round.toggleTip : undefined}
            backLabel={isTipShown ? 'Hide the tip' : 'Give me a tip'}
        />
    )

    const marks = (
        <ol aria-label={`Question ${position + 1} of ${total}`} className={cn('flex items-center gap-1', isBare ? 'w-16 shrink-0' : 'w-full')}>
            {Array.from({ length: total }, (_, index) => (
                <li
                    key={index}
                    aria-label={`Question ${index + 1}${index in results ? results[index] ? ', answered right' : ', answered wrong' : ''}`}
                    aria-current={index === position ? 'step' : undefined}
                    className={cn(
                        'min-w-0 flex-1 rounded-full transition-all duration-300',
                        index === position ? 'h-3.5' : 'h-2.5',
                        index in results ? results[index] ? 'bg-emerald-500' : 'bg-rose-400' : index === position ? 'bg-blue-600' : 'bg-slate-200',
                    )}
                />
            ))}
        </ol>
    )

    const points = (
        <span ref={xpRef} role='img' aria-label={`${earnedXp} points in this practice`} className='inline-flex shrink-0 items-center gap-0.5 text-xs font-bold text-amber-700'>
            <ZapIcon aria-hidden='true' className='size-3.5 fill-amber-400 text-amber-500' />
            {earnedXp}
        </span>
    )

    if (isCompact) {
        return (
            <section aria-label={`Practice, question ${position + 1} of ${total}`} className='flex max-h-[56dvh] shrink-0 flex-col border-t border-slate-200 bg-white'>
                <div className='flex items-center gap-2.5 pl-1 pr-3 pt-1'>
                    <Link to='/learn' aria-label='Leave practice: all lessons' className='flex size-9 shrink-0 items-center justify-center rounded-full text-slate-500 outline-none hover:bg-slate-100 hover:text-slate-800 focus-visible:ring-2 focus-visible:ring-blue-300'>
                        <XIcon aria-hidden='true' className='size-5' />
                    </Link>
                    {isBare && <p className='min-w-0 flex-1 truncate text-sm font-semibold text-slate-900'>What is it for?</p>}
                    {marks}
                    {points}
                </div>
                <div className='min-h-0 flex-1 space-y-1.5 overflow-y-auto px-3 pb-2 pt-1'>
                    {feedback || (isOnTip ? talk : <>{!isBare && source}{card}</>)}
                </div>
                <div className='px-3 pb-2'>{getButtons()}</div>
            </section>
        )
    }

    return (
        <section aria-label={`Practice, question ${position + 1} of ${total}`} className='flex h-full flex-col border-r border-slate-200 bg-white'>
            <header className='border-b border-slate-200 px-5 pb-3 pt-4'>
                <div className='flex items-center justify-between gap-3'>
                    <p className='text-xs font-semibold uppercase tracking-wide text-blue-700'>Question {position + 1} of {total}</p>
                    {points}
                </div>
                <h1 className='mt-1 text-xl font-bold tracking-tight text-slate-950'>Practice</h1>
                <div className='mt-2 flex min-h-6 items-center'>{marks}</div>
            </header>
            <div className='min-h-0 flex-1 space-y-3 overflow-y-auto px-5 py-5'>
                {talk}
                {source}
                {card}
            </div>
            <footer className='space-y-3 border-t border-slate-200 px-5 py-4'>
                {feedback}
                {getButtons()}
            </footer>
        </section>
    )
}

export default PracticePanel
