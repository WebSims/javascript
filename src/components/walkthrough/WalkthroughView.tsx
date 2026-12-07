import React, { useEffect, useMemo, useState } from 'react'
import { useHotkeys } from 'react-hotkeys-hook'
import { useSimulatorStore } from '@/hooks/useSimulatorStore'
import { buildWalkthrough, WalkStep } from '@/core/walkthrough'
import CodePanel from '@/components/walkthrough/CodePanel'
import CallStack from '@/components/walkthrough/CallStack'
import StepBar from '@/components/walkthrough/StepBar'

const PLAY_INTERVAL_MS = 1500

const WalkthroughView: React.FC = () => {
    const { steps, files, activeFile, simulatorError, astError, changeStep } = useSimulatorStore()
    const code = files[activeFile] || ''
    const [index, setIndex] = useState(0)
    const [isPlaying, setIsPlaying] = useState(false)

    const { walk, buildError } = useMemo<{ walk: WalkStep[], buildError: string | null }>(() => {
        if (steps.length === 0) return { walk: [], buildError: null }
        try {
            return { walk: buildWalkthrough(steps, code), buildError: null }
        } catch (error) {
            return { walk: [], buildError: error instanceof Error ? error.message : 'Unknown error' }
        }
    }, [steps, code])

    const total = walk.length
    const current = walk[Math.min(index, total - 1)]

    useEffect(() => {
        setIndex(0)
        setIsPlaying(false)
    }, [walk])

    useEffect(() => {
        if (current) changeStep(current.engineIndex)
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [current])

    useEffect(() => {
        if (!isPlaying) return
        if (index >= total - 1) {
            setIsPlaying(false)
            return
        }
        const timer = setTimeout(() => setIndex(index + 1), PLAY_INTERVAL_MS)
        return () => clearTimeout(timer)
    }, [isPlaying, index, total])

    const handleNext = () => setIndex(value => Math.min(value + 1, total - 1))
    const handleBack = () => setIndex(value => Math.max(value - 1, 0))
    const handleRestart = () => {
        setIsPlaying(false)
        setIndex(0)
    }
    const handleTogglePlay = () => setIsPlaying(value => !value)
    const handleSeek = (value: number) => {
        setIsPlaying(false)
        setIndex(value)
    }

    useHotkeys('right, pagedown', handleNext, { preventDefault: true }, [total])
    useHotkeys('left, pageup', handleBack, { preventDefault: true }, [total])
    useHotkeys('home', handleRestart, { preventDefault: true }, [total])

    const errorMessage = astError || simulatorError || buildError
    if (errorMessage) {
        return (
            <div className='flex h-full items-center justify-center p-6'>
                <div role='alert' className='max-w-lg rounded-xl border border-red-200 bg-red-50 p-6 text-slate-800'>
                    <h2 className='mb-2 text-lg font-semibold'>The simulator can't run this code yet</h2>
                    <p className='font-mono text-sm text-red-700'>{errorMessage}</p>
                </div>
            </div>
        )
    }

    if (!current) {
        return <div className='flex h-full items-center justify-center text-slate-400'>Preparing the steps…</div>
    }

    return (
        <div className='flex h-full flex-col bg-slate-50'>
            <div className='grid min-h-0 flex-1 grid-rows-[minmax(0,2fr)_minmax(0,3fr)] gap-3 p-3 lg:grid-cols-2 lg:grid-rows-1 lg:gap-4 lg:p-4'>
                <CodePanel code={code} highlight={current.highlight} />
                <CallStack frames={current.frames} output={current.output} />
            </div>
            <StepBar
                sentence={current.sentence}
                index={index}
                total={total}
                isPlaying={isPlaying}
                onBack={handleBack}
                onNext={handleNext}
                onRestart={handleRestart}
                onTogglePlay={handleTogglePlay}
                onSeek={handleSeek}
            />
        </div>
    )
}

export default WalkthroughView
