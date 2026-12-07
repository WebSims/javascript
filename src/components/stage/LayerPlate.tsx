import React from 'react'
import { cn } from '@/lib/utils'
import { Layer } from '@/core/stepViews'
import CodeSheet from '@/components/stage/CodeSheet'
import MemorySheet from '@/components/stage/MemorySheet'
import { getLayerColor } from '@/components/stage/colors'

type LayerPlateProps = {
    layer: Layer
    code: string
    maxDepth: number
    transform: string
    opacity: number
    isLeaving?: boolean
}

const StatusPill: React.FC<{ layer: Layer }> = ({ layer }) => {
    if (layer.status === 'returning') {
        return (
            <span className='rounded-full bg-emerald-500 px-3 py-0.5 text-sm font-semibold text-white'>
                gives back <span className='font-mono'>{layer.result}</span>
            </span>
        )
    }
    if (layer.status === 'waiting') {
        return (
            <span className='rounded-full bg-amber-300 px-3 py-0.5 text-sm font-semibold text-amber-950'>
                waiting for <span className='font-mono'>{layer.waitingFor}</span>
            </span>
        )
    }
    return (
        <span className='flex items-center gap-1.5 rounded-full bg-white/90 px-3 py-0.5 text-sm font-semibold text-slate-800'>
            <span className='h-2 w-2 animate-pulse rounded-full bg-emerald-500' />
            running
        </span>
    )
}

const LayerPlate: React.FC<LayerPlateProps> = ({ layer, code, maxDepth, transform, opacity, isLeaving = false }) => {
    const color = getLayerColor(layer.depth, maxDepth)
    const isActive = layer.status !== 'waiting'

    return (
        <div
            className={cn('absolute left-1/2 top-0 w-[min(920px,94%)]', isLeaving && 'pointer-events-none')}
            style={{
                transform,
                opacity,
                transformStyle: 'preserve-3d',
                transition: 'transform 600ms cubic-bezier(0.22, 1, 0.36, 1), opacity 500ms ease',
            }}
            aria-hidden={isLeaving}
        >
            <div className='animate-in fade-in slide-in-from-top-16 duration-500' style={{ transformStyle: 'preserve-3d' }}>
                <section
                    aria-label={`${layer.title}, ${layer.status}`}
                    className={cn('rounded-2xl border bg-white', isActive ? 'border-slate-300 shadow-2xl' : 'border-slate-200 shadow-lg')}
                    style={{ transformStyle: 'preserve-3d' }}
                >
                    <header
                        className='flex items-center gap-3 rounded-t-2xl px-4 py-2.5'
                        style={{ backgroundColor: color.backgroundColor, color: color.textColor }}
                    >
                        <h3 className={cn('shrink-0 text-lg font-bold', layer.depth > 0 && 'font-mono')}>{layer.title}</h3>
                        {layer.status === 'waiting' && layer.line && (
                            <span className='min-w-0 truncate font-mono text-sm opacity-90'>{layer.line}</span>
                        )}
                        <span className='ml-auto shrink-0'>
                            <StatusPill layer={layer} />
                        </span>
                    </header>
                    <div className='flex flex-col gap-3 p-3 sm:flex-row sm:gap-4 lg:p-4' style={{ transformStyle: 'preserve-3d' }}>
                        <CodeSheet
                            code={code}
                            range={layer.codeRange}
                            subs={layer.subs}
                            focus={layer.focus}
                            isWaiting={layer.status === 'waiting'}
                        />
                        <MemorySheet cells={layer.memory} isActive={isActive} />
                    </div>
                </section>
            </div>
        </div>
    )
}

export default LayerPlate
