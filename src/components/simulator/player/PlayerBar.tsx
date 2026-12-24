import React, { useEffect, useRef, useState } from 'react'
import { useHotkeys } from 'react-hotkeys-hook'
import { StepBackIcon, StepForwardIcon, RedoDotIcon, ArrowDownToDotIcon, CornerDownRightIcon, ArrowUpFromDotIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useSimulatorStore } from '@/hooks/useSimulatorStore'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { Kbd } from '@/components/ui/kbd'
import { isPlayerUsed, markPlayerUsed } from '@/lib/storage'
import { useLevel } from '@/hooks/useLevel'
import StepSlider from './StepSlider'
import StepNote from './StepNote'
import EndChoices from './EndChoices'
import StopNotice from './StopNotice'

type PlayerButtonProps = {
    label: string
    // the word under the button on a phone, where no tooltip shows
    caption: string
    // what the tooltip says while the button can be used
    hint: React.ReactNode
    isDisabled: boolean
    onPress: () => void
    // a button that is held down presses again and again, like a key
    repeats?: boolean
    // the main button of the player stands out from the others
    isPrimary?: boolean
    // a slow ring around the button says: start here
    isCalling?: boolean
    children: React.ReactNode
}

// How a held button repeats, in milliseconds: after a wait, at a steady pace.
const HOLD = { after: 420, every: 110 }

const PlayerButton: React.FC<PlayerButtonProps> = ({ label, caption, hint, isDisabled, onPress, repeats = false, isPrimary = false, isCalling = false, children }) => {
    const handlePress = () => {
        if (!isDisabled) onPress()
    }

    // The newest press: a held button goes on pressing while the step changes under it.
    const pressRef = useRef(handlePress)
    useEffect(() => {
        pressRef.current = handlePress
    })
    const holdRef = useRef({ wait: 0, pace: 0, hasRepeated: false })

    const stopHold = () => {
        window.clearTimeout(holdRef.current.wait)
        window.clearInterval(holdRef.current.pace)
    }

    useEffect(() => stopHold, [])

    const handlePointerDown = (e: React.PointerEvent) => {
        if (!repeats || isDisabled || e.button !== 0) return
        stopHold()
        const hold = { wait: 0, pace: 0, hasRepeated: false }
        hold.wait = window.setTimeout(() => {
            hold.hasRepeated = true
            pressRef.current()
            hold.pace = window.setInterval(() => pressRef.current(), HOLD.every)
        }, HOLD.after)
        holdRef.current = hold
    }

    // The click that ends a hold is not one more press.
    const handleClick = () => {
        const { hasRepeated } = holdRef.current
        holdRef.current.hasRepeated = false
        if (!hasRepeated) handlePress()
    }

    const handleKeyDown = (e: React.KeyboardEvent) => {
        if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            handlePress()
        }
    }

    // A long press on a phone holds the button: it opens no menu.
    const handleContextMenu = (e: React.MouseEvent) => {
        if (repeats) e.preventDefault()
    }

    return (
        <TooltipProvider>
            <Tooltip>
                <TooltipTrigger asChild>
                    <button
                        onClick={handleClick}
                        onKeyDown={handleKeyDown}
                        onPointerDown={handlePointerDown}
                        onPointerUp={stopHold}
                        onPointerLeave={stopHold}
                        onPointerCancel={stopHold}
                        onContextMenu={handleContextMenu}
                        className={cn(
                            // on a phone: as big as a fingertip, with its name under it
                            'flex h-12 flex-1 touch-manipulation select-none flex-col items-center justify-center gap-0.5 rounded-xl [-webkit-touch-callout:none]',
                            'short:h-11 short:w-11 short:flex-none',
                            'lg:h-12 lg:w-14 lg:flex-none lg:rounded-xl lg:px-1',
                            'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600',
                            isPrimary ? 'relative bg-slate-900 text-white' : 'text-gray-700',
                            isDisabled
                                ? 'opacity-50 cursor-not-allowed'
                                : cn(isPrimary ? 'hover:bg-slate-700 max-lg:active:bg-slate-700' : 'hover:bg-gray-100 max-lg:active:bg-gray-200', 'max-lg:active:scale-95 max-lg:transition-transform'),
                        )}
                        aria-label={label}
                        tabIndex={0}
                        disabled={isDisabled}
                    >
                        {isCalling && <span aria-hidden='true' className='pointer-events-none absolute inset-0 rounded-[inherit] bg-slate-900/40 animate-ping [animation-duration:1.8s] motion-reduce:hidden' />}
                        {children}
                        <span aria-hidden='true' className={cn('text-[11px] font-medium leading-none short:hidden lg:text-[10px]', isPrimary ? 'text-white' : 'text-gray-600')}>{caption}</span>
                    </button>
                </TooltipTrigger>
                <TooltipContent>
                    {isDisabled ? <p>Fix syntax error to enable</p> : <p className='flex items-center gap-2'>{hint}</p>}
                </TooltipContent>
            </Tooltip>
        </TooltipProvider>
    )
}

// How to start, said once: it stands over the buttons on a wide screen until the learner moves
// through the run for the first time.
const StartHint: React.FC = () => (
    <p
        role='note'
        className='pointer-events-none absolute bottom-full left-0 z-40 mb-3 hidden w-max max-w-xs rounded-xl bg-slate-900 px-3.5 py-2.5 text-sm leading-snug text-white shadow-lg animate-in fade-in slide-in-from-bottom-2 duration-300 motion-reduce:animate-none lg:block'
    >
        <strong className='font-semibold'>Drag the knob</strong> to watch the code run, as slowly as you like.
        <br />
        <strong className='font-semibold'>Next</strong> goes one step at a time.
        <span aria-hidden='true' className='absolute left-4 top-full h-0 w-0 border-x-8 border-t-8 border-x-transparent border-t-slate-900' />
    </p>
)

type PlayerBarProps = {
    // true in the playground, where the learner drives the player alone: the end offers what
    // to do next, and a first visit is told how to start. A lesson has its coach for all of that.
    isFree?: boolean
}

const PlayerBar: React.FC<PlayerBarProps> = ({ isFree = false }) => {
    const {
        isPlaying,
        stepForward,
        stepBackward,
        stepOut,
        nextStatement,
        changeStep,
        astError,
        currentStep,
        totalSteps,
        isRunning,
    } = useSimulatorStore()
    const { isAdvanced } = useLevel()

    // Disable player controls when there's an AST error or no current step, and while a program runs
    const isDisabled = Boolean(astError) || !currentStep || isRunning

    const isAtEnd = !!currentStep && totalSteps > 1 && currentStep.index === totalSteps - 1
    const hasEndChoices = isFree && isAtEnd && !isPlaying

    // The first time in the playground, the player says how to start. Leaving the first step is
    // the end of that, for good.
    const [isNew, setIsNew] = useState(() => isFree && !isPlayerUsed())
    const hasMoved = isPlaying || (!!currentStep && currentStep.index > 0)
    if (isNew && hasMoved) setIsNew(false)
    useEffect(() => {
        if (isFree && hasMoved) markPlayerUsed()
    }, [isFree, hasMoved])
    const hasHint = isNew && !isDisabled

    const stepIn = () => nextStatement(false)
    const stepOver = () => nextStatement(true)

    // Arrow keys and presentation clickers (Page Up / Page Down) move one step
    useHotkeys('right, pagedown', () => !isDisabled && stepForward(), { preventDefault: true }, [isDisabled, stepForward])
    useHotkeys('left, pageup', () => !isDisabled && stepBackward(), { preventDefault: true }, [isDisabled, stepBackward])
    // Home and End go to the first and the last step, as on any slider. Only in the playground:
    // a lesson is a page that scrolls, and the two keys scroll it.
    useHotkeys('home', () => !isDisabled && changeStep(0), { preventDefault: true, enabled: isFree }, [isDisabled, changeStep])
    useHotkeys('end', () => !isDisabled && changeStep(totalSteps - 1), { preventDefault: true, enabled: isFree }, [isDisabled, changeStep, totalSteps])
    // With Shift, a statement at a time: for a beginner the next line that runs, for an advanced
    // learner the next one of this call, with the calls it makes played as one step. The keys of
    // a debugger work too.
    useHotkeys('shift+right', () => !isDisabled && (isAdvanced ? stepOver() : stepIn()), { preventDefault: true }, [isDisabled, isAdvanced, nextStatement])
    useHotkeys('shift+down, f11', () => !isDisabled && stepIn(), { preventDefault: true, enabled: isAdvanced }, [isDisabled, nextStatement])
    useHotkeys('f10', () => !isDisabled && stepOver(), { preventDefault: true, enabled: isAdvanced }, [isDisabled, nextStatement])
    useHotkeys('shift+up, shift+f11', () => !isDisabled && stepOut(), { preventDefault: true, enabled: isAdvanced }, [isDisabled, stepOut])

    // On a phone the player is three lines: the sentence of the step, the slider, and the buttons
    // under the thumbs. A phone on its side is short: the sentence stands beside the buttons.
    // On a desktop the buttons stand beside the slider, and the sentence under it.
    return (
        <div className="w-full flex flex-wrap items-center lg:relative border-t border-slate-200 px-2.5 pt-1 pb-1.5 lg:py-0 lg:px-2.5 bg-slate-50">
            {/* At the end of a run: on a wide screen a card over the corner of the stage, on a phone
                a line of the player. */}
            {hasEndChoices && (
                <EndChoices className="order-0 w-full pb-1 pt-0.5 short:hidden animate-in fade-in duration-300 motion-reduce:animate-none lg:absolute lg:bottom-full lg:right-3 lg:z-40 lg:mb-3 lg:w-auto lg:rounded-xl lg:border lg:border-slate-200 lg:bg-white lg:p-2 lg:pl-3.5 lg:shadow-lg lg:slide-in-from-bottom-2" />
            )}
            {/* In the playground, a run the simulator had to stop says so from its first step, in the
                same places. A lesson has its coach to say it. */}
            {isFree && !isAtEnd && !isDisabled && (
                <StopNotice className="order-0 w-full px-1.5 pb-1 pt-1 short:hidden lg:absolute lg:bottom-full lg:right-3 lg:z-40 lg:mb-3 lg:w-auto lg:max-w-md lg:rounded-xl lg:border lg:border-amber-200 lg:bg-amber-50 lg:p-2 lg:pl-3.5 lg:shadow-lg" />
            )}
            <StepNote className="order-1 w-full short:order-3 short:w-auto short:flex-1 lg:hidden" />

            <div
                role='toolbar'
                aria-label={isAdvanced ? 'Debugger steps' : 'Steps'}
                className="order-3 w-full sm:mx-auto sm:max-w-xl short:order-2 short:mx-0 short:w-auto lg:mx-0 lg:w-auto lg:absolute z-30 top-2.5 flex items-center gap-1 lg:gap-1.5 justify-start lg:px-0"
            >
                {hasHint && <StartHint />}

                <PlayerButton label="Step back" caption="Back" hint={<>{isAdvanced ? 'Step back' : 'One step back'} <Kbd>←</Kbd></>} isDisabled={isDisabled} onPress={stepBackward} repeats>
                    <StepBackIcon size={20} />
                </PlayerButton>

                <PlayerButton label={isAdvanced ? 'Step' : 'Next step'} caption={isAdvanced ? 'Step' : 'Next'} hint={<>{isAdvanced ? 'Next evaluation step' : 'One step on'} <Kbd>→</Kbd></>} isDisabled={isDisabled} onPress={stepForward} repeats isPrimary={isFree} isCalling={hasHint}>
                    <StepForwardIcon size={20} />
                </PlayerButton>

                {isAdvanced ? (
                    <>
                        <PlayerButton label="Step over" caption="Over" hint={<>Step over: the next statement of this call <Kbd>F10</Kbd></>} isDisabled={isDisabled} onPress={stepOver} repeats>
                            <RedoDotIcon size={20} />
                        </PlayerButton>
                        <PlayerButton label="Step in" caption="In" hint={<>Step in: the next statement, inside a call too <Kbd>F11</Kbd></>} isDisabled={isDisabled} onPress={stepIn} repeats>
                            <ArrowDownToDotIcon size={20} />
                        </PlayerButton>
                        <PlayerButton label="Step out" caption="Out" hint={<>Step out: on to where this call returns <Kbd>Shift</Kbd><Kbd>F11</Kbd></>} isDisabled={isDisabled} onPress={stepOut}>
                            <ArrowUpFromDotIcon size={20} />
                        </PlayerButton>
                    </>
                ) : (
                    <PlayerButton label="Next line" caption="Next line" hint={<>On to the next line of code that runs <Kbd>Shift</Kbd><Kbd>→</Kbd></>} isDisabled={isDisabled} onPress={stepIn} repeats>
                        <CornerDownRightIcon size={20} />
                    </PlayerButton>
                )}
            </div>

            <div className='order-2 w-full short:order-1 px-1 lg:px-2'>
                <StepSlider inset={isAdvanced ? 'lg:ml-80' : 'lg:ml-48'} />
            </div>
        </div>
    )
}

export default PlayerBar
