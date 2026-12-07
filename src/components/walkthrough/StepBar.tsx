import React from 'react'
import { ChevronLeftIcon, ChevronRightIcon, PauseIcon, PlayIcon, RotateCcwIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Slider } from '@/components/ui/slider'

type StepBarProps = {
    sentence: string
    index: number
    total: number
    isPlaying: boolean
    onBack: () => void
    onNext: () => void
    onRestart: () => void
    onTogglePlay: () => void
    onSeek: (index: number) => void
}

const StepBar: React.FC<StepBarProps> = ({ sentence, index, total, isPlaying, onBack, onNext, onRestart, onTogglePlay, onSeek }) => {
    const isFirst = index === 0
    const isLast = index === total - 1

    const handleSeek = (values: number[]) => {
        onSeek(values[0])
    }

    return (
        <div className='border-t border-slate-200 bg-white px-4 py-3 lg:px-6 lg:py-4'>
            <p aria-live='polite' className='min-h-[3.5rem] text-lg leading-snug text-slate-900 lg:min-h-[4rem] lg:text-2xl'>
                {sentence}
            </p>
            <div className='mt-3 flex items-center gap-2 lg:gap-3'>
                <Button variant='outline' size='lg' className='px-4' onClick={onBack} disabled={isFirst} aria-label='Previous step'>
                    <ChevronLeftIcon />
                    <span className='hidden sm:inline'>Back</span>
                </Button>
                {isLast ? (
                    <Button size='lg' className='bg-blue-600 px-5 hover:bg-blue-700' onClick={onRestart} aria-label='Start over'>
                        <RotateCcwIcon />
                        Start over
                    </Button>
                ) : (
                    <Button size='lg' className='bg-blue-600 px-5 hover:bg-blue-700' onClick={onNext} aria-label='Next step'>
                        Next
                        <ChevronRightIcon />
                    </Button>
                )}
                <Button
                    variant='ghost'
                    size='icon'
                    onClick={onTogglePlay}
                    disabled={isLast}
                    aria-label={isPlaying ? 'Pause' : 'Play automatically'}
                >
                    {isPlaying ? <PauseIcon /> : <PlayIcon />}
                </Button>
                <Slider
                    className='mx-2 flex-1 [&>span:first-child]:bg-slate-200 [&_.bg-primary]:bg-blue-600'
                    value={[index]}
                    min={0}
                    max={Math.max(total - 1, 0)}
                    step={1}
                    onValueChange={handleSeek}
                    aria-label='Step'
                />
                <span className='shrink-0 text-sm tabular-nums text-slate-500'>
                    {index + 1} / {total}
                </span>
            </div>
        </div>
    )
}

export default StepBar
