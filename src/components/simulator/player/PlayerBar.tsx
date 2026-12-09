import React from 'react'
import { useHotkeys } from 'react-hotkeys-hook'
import { PlayIcon, PauseIcon, SkipBackIcon, SkipForwardIcon, RedoDotIcon, ArrowUpFromDotIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useSimulatorStore } from '@/hooks/useSimulatorStore'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { Kbd } from '@/components/ui/kbd'
import StepSlider from './StepSlider'

type PlayerButtonProps = {
    label: string
    // what the tooltip says while the button can be used
    hint: React.ReactNode
    isDisabled: boolean
    onPress: () => void
    className?: string
    children: React.ReactNode
}

const PlayerButton: React.FC<PlayerButtonProps> = ({ label, hint, isDisabled, onPress, className, children }) => {
    const handlePress = () => {
        if (!isDisabled) onPress()
    }

    const handleKeyDown = (e: React.KeyboardEvent) => {
        if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            handlePress()
        }
    }

    return (
        <TooltipProvider>
            <Tooltip>
                <TooltipTrigger asChild>
                    <button
                        onClick={handlePress}
                        onKeyDown={handleKeyDown}
                        className={cn('p-1 lg:p-2 rounded-full', isDisabled ? 'opacity-50 cursor-not-allowed' : 'hover:bg-gray-100', className)}
                        aria-label={label}
                        tabIndex={0}
                        disabled={isDisabled}
                    >
                        {children}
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

    return (
        <div className="w-full flex flex-col-reverse lg:relative border-t border-slate-200 px-2.5 py-2 lg:py-0 lg:px-2.5 bg-slate-50">
            <div className="lg:absolute z-30 top-4 flex items-center gap-2 justify-start px-1.5 lg:px-0">
                <PlayerButton
                    label={isPlaying ? "Pause simulation" : "Play simulation"}
                    hint={isPlaying ? "Pause" : "Play"}
                    isDisabled={isDisabled}
                    onPress={togglePlaying}
                >
                    {isPlaying ? <PauseIcon size={20} className="text-gray-700" /> : <PlayIcon size={20} className="text-gray-700" />}
                </PlayerButton>

                <PlayerButton label="Step backward" hint={<>Step backward <Kbd>←</Kbd></>} isDisabled={isDisabled} onPress={stepBackward}>
                    <SkipBackIcon size={20} className="text-gray-700" />
                </PlayerButton>

                <PlayerButton label="Step forward" hint={<>Step forward <Kbd>→</Kbd></>} isDisabled={isDisabled} onPress={stepForward}>
                    <SkipForwardIcon size={20} className="text-gray-700" />
                </PlayerButton>

                {/* On a phone the sentence of the step stands beside the buttons, with room for three. */}
                <PlayerButton label="Skip a call" hint={<>Step forward, but skip a call <Kbd>Shift</Kbd><Kbd>→</Kbd></>} isDisabled={isDisabled} onPress={stepOver} className="hidden lg:block">
                    <RedoDotIcon size={20} className="text-gray-700" />
                </PlayerButton>

                <PlayerButton label="Finish this call" hint={<>Finish this call <Kbd>Shift</Kbd><Kbd>↑</Kbd></>} isDisabled={isDisabled} onPress={stepOut} className="hidden lg:block">
                    <ArrowUpFromDotIcon size={20} className="text-gray-700" />
                </PlayerButton>
            </div>

            <div className='w-full px-1 lg:px-2'>
                <StepSlider />
            </div>
        </div>
    )
}

export default PlayerBar
