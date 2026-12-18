import React, { useEffect, useRef } from 'react'
import { useHotkeys } from 'react-hotkeys-hook'
import { PlayIcon, PauseIcon, SkipBackIcon, SkipForwardIcon, RedoDotIcon, ArrowUpFromDotIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useSimulatorStore } from '@/hooks/useSimulatorStore'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { Kbd } from '@/components/ui/kbd'
import StepSlider from './StepSlider'
import StepNote from './StepNote'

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
    children: React.ReactNode
}

// How a held button repeats, in milliseconds: after a wait, at a steady pace.
const HOLD = { after: 420, every: 110 }

const PlayerButton: React.FC<PlayerButtonProps> = ({ label, caption, hint, isDisabled, onPress, repeats = false, children }) => {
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
                            'lg:h-auto lg:flex-none lg:rounded-full lg:p-2',
                            isDisabled ? 'opacity-50 cursor-not-allowed' : 'hover:bg-gray-100 max-lg:active:scale-95 max-lg:active:bg-gray-200 max-lg:transition-transform',
                        )}
                        aria-label={label}
                        tabIndex={0}
                        disabled={isDisabled}
                    >
                        {children}
                        <span aria-hidden='true' className='text-[11px] font-medium leading-none text-gray-600 short:hidden lg:hidden'>{caption}</span>
                    </button>
                </TooltipTrigger>
                <TooltipContent>
                    {isDisabled ? <p>Fix syntax error to enable</p> : <p className='flex items-center gap-2'>{hint}</p>}
                </TooltipContent>
            </Tooltip>
        </TooltipProvider>
    )
}

const PlayerBar = () => {
    const {
        isPlaying,
        togglePlaying,
        stepForward,
        stepBackward,
        stepOver,
        stepOut,
        astError,
        currentStep,
        isRunning,
    } = useSimulatorStore()

    // Disable player controls when there's an AST error or no current step, and while a program runs
    const isDisabled = Boolean(astError) || !currentStep || isRunning

    // Arrow keys and presentation clickers (Page Up / Page Down) move one step
    useHotkeys('right, pagedown', () => !isDisabled && stepForward(), { preventDefault: true }, [isDisabled, stepForward])
    useHotkeys('left, pageup', () => !isDisabled && stepBackward(), { preventDefault: true }, [isDisabled, stepBackward])
    // With Shift, a whole call is one step: a long run has far too many steps to take one by one
    useHotkeys('shift+right', () => !isDisabled && stepOver(), { preventDefault: true }, [isDisabled, stepOver])
    useHotkeys('shift+up', () => !isDisabled && stepOut(), { preventDefault: true }, [isDisabled, stepOut])

    // On a phone the player is three lines: the sentence of the step, the slider, and the buttons
    // under the thumbs. A phone on its side is short: the sentence stands beside the buttons.
    // On a desktop the buttons stand beside the slider, and the sentence under it.
    return (
        <div className="w-full flex flex-wrap items-center lg:relative border-t border-slate-200 px-2.5 pt-1 pb-1.5 lg:py-0 lg:px-2.5 bg-slate-50">
            <StepNote className="order-1 w-full short:order-3 short:w-auto short:flex-1 lg:hidden" />

            <div className="order-3 w-full sm:mx-auto sm:max-w-xl short:order-2 short:mx-0 short:w-auto lg:mx-0 lg:w-auto lg:absolute z-30 top-4 flex items-center gap-1 lg:gap-2 justify-start lg:px-0">
                <PlayerButton
                    label={isPlaying ? "Pause simulation" : "Play simulation"}
                    caption={isPlaying ? "Pause" : "Play"}
                    hint={isPlaying ? "Pause" : "Play"}
                    isDisabled={isDisabled}
                    onPress={togglePlaying}
                >
                    {isPlaying ? <PauseIcon size={20} className="text-gray-700" /> : <PlayIcon size={20} className="text-gray-700" />}
                </PlayerButton>

                <PlayerButton label="Step backward" caption="Back" hint={<>Step backward <Kbd>←</Kbd></>} isDisabled={isDisabled} onPress={stepBackward} repeats>
                    <SkipBackIcon size={20} className="text-gray-700" />
                </PlayerButton>

                <PlayerButton label="Step forward" caption="Next" hint={<>Step forward <Kbd>→</Kbd></>} isDisabled={isDisabled} onPress={stepForward} repeats>
                    <SkipForwardIcon size={20} className="text-gray-700" />
                </PlayerButton>

                <PlayerButton label="Skip a call" caption="Skip call" hint={<>Step forward, but skip a call <Kbd>Shift</Kbd><Kbd>→</Kbd></>} isDisabled={isDisabled} onPress={stepOver}>
                    <RedoDotIcon size={20} className="text-gray-700" />
                </PlayerButton>

                <PlayerButton label="Finish this call" caption="Finish call" hint={<>Finish this call <Kbd>Shift</Kbd><Kbd>↑</Kbd></>} isDisabled={isDisabled} onPress={stepOut}>
                    <ArrowUpFromDotIcon size={20} className="text-gray-700" />
                </PlayerButton>
            </div>

            <div className='order-2 w-full short:order-1 px-1 lg:px-2'>
                <StepSlider />
            </div>
        </div>
    )
}

export default PlayerBar
