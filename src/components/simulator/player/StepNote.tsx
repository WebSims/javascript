import React, { useLayoutEffect, useRef, useState } from 'react'
import { ChevronDownIcon, ChevronUpIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import NarrationControls from '@/voice/NarrationControls'
import { useVoice } from '@/voice/useVoice'
import { useSimulatorStore } from '@/hooks/useSimulatorStore'
import { useLevel } from '@/hooks/useLevel'
import { useResponsive } from '@/hooks/useResponsive'
import { getStepTag, getStepClassName, getStepTooltip } from '@/components/simulator/player/steps'

type StepNoteProps = {
    className?: string
    // false where a card with a button sits right above the player: a sentence that opens by
    // itself would cover the button
    canOpenItself?: boolean
}

// What the step does, in one sentence, on a line of its own. It is the player's note on a phone
// or a tablet, where there is no room for it under the slider. It keeps the room of two lines,
// so the player keeps its height from step to step. A longer sentence is cut: a tap opens it,
// and a small "more" under the step count says so. At the step where an error is thrown, the
// whole sentence opens by itself: JavaScript's own words fill the two lines, and the plain
// help comes after them.
const StepNote: React.FC<StepNoteProps> = ({ className, canOpenItself = true }) => {
    const { steps, stepViews, currentStep, astError, isRunning, isPlaying } = useSimulatorStore()
    const { level } = useLevel()
    const { isMobile } = useResponsive()
    const { isOn: isVoiceOn } = useVoice()
    const textRef = useRef<HTMLSpanElement>(null)
    const [isCut, setIsCut] = useState(false)
    // the step whose whole sentence is open: the next step starts cut again
    const [openStep, setOpenStep] = useState<number | null>(null)
    // the step whose sentence opened by itself and was shut by the learner, in which run
    const [shut, setShut] = useState<{ steps: unknown, index: number } | null>(null)

    const index = currentStep?.index ?? -1
    const hasStep = !!currentStep && !astError && !isRunning
    const sentence = currentStep && hasStep
        ? stepViews.at(currentStep.index)?.sentence || getStepTooltip(currentStep.type, level)
        : astError ? 'Fix the syntax error to run the code' : isRunning ? '' : 'No steps to show'
    // Not while the run plays: the sentence would flash by over the canvas.
    const opensItself = canOpenItself && hasStep && isCut && currentStep.bubbleUp === 'throw' && !isPlaying && !(shut?.steps === steps && shut.index === index)
    const isOpen = hasStep && (openStep === index || opensItself)

    useLayoutEffect(() => {
        const text = textRef.current
        setIsCut(!!text && text.scrollHeight > text.clientHeight + 1)
    }, [sentence])

    const handleToggle = () => {
        if (isOpen) {
            setOpenStep(null)
            setShut({ steps, index })
        } else if (isCut) {
            setOpenStep(index)
        }
    }

    const stepTag = currentStep && hasStep ? getStepTag(currentStep.type, currentStep) : ''
    const tag = stepTag.trim() && currentStep && (
        <span aria-hidden='true' className={cn('inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold text-gray-800', getStepClassName(currentStep.type, currentStep))}>
            {stepTag}
        </span>
    )

    return (
        <div className={cn('relative flex min-w-0 items-center', className)}>
            <button
                type='button'
                onClick={handleToggle}
                aria-expanded={isCut || isOpen ? isOpen : undefined}
                className={cn('flex h-11 min-w-0 flex-1 touch-manipulation items-center gap-2 px-1.5 text-left', !isCut && !isOpen && 'cursor-default')}
            >
                {/* With the voice on, its buttons need this room. */}
                {!isVoiceOn && tag}
                <span
                    ref={textRef}
                    aria-live='polite'
                    className={cn('line-clamp-2 min-w-0 flex-1 text-[15px] font-medium leading-5', hasStep ? 'text-gray-900' : 'text-gray-500')}
                >
                    {sentence}
                </span>
                {hasStep && (
                    <span className='flex min-w-10 shrink-0 flex-col items-end gap-0.5'>
                        <span className='text-xs tabular-nums text-gray-500'>{index + 1}/{steps.length}</span>
                        {isCut && (
                            <span data-more className='flex items-center text-[11px] font-semibold leading-3 text-blue-600'>
                                more<ChevronUpIcon aria-hidden='true' className='h-3 w-3' />
                            </span>
                        )}
                    </span>
                )}
            </button>
            {/* The voice that reads the sentence out, beside it. Not on a computer, where this note is
                hidden and the slider has the buttons: two of them would both ask to download the
                voice, and the hidden one would take the question away again. */}
            {hasStep && isMobile && <NarrationControls isCompact />}

            {/* The whole sentence, over the canvas: the player keeps its height. */}
            {isOpen && (
                <button
                    type='button'
                    onClick={handleToggle}
                    aria-label='Show less of the sentence'
                    className='absolute inset-x-0 bottom-0 z-40 flex max-h-[45dvh] touch-manipulation items-start gap-2 overflow-y-auto rounded-xl border border-slate-200 bg-white px-1.5 py-3 text-left shadow-lg'
                >
                    {tag}
                    <span className='min-w-0 flex-1 wrap-anywhere text-[15px] font-medium leading-5 text-gray-900'>{sentence}</span>
                    <span className='flex shrink-0 items-center text-[11px] font-semibold leading-5 text-blue-600'>
                        less<ChevronDownIcon aria-hidden='true' className='h-3 w-3' />
                    </span>
                </button>
            )}
        </div>
    )
}

export default StepNote
