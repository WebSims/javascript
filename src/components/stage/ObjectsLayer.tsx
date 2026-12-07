import React from 'react'
import { HeapItem } from '@/core/stepViews'
import { getObjectColor } from '@/components/stage/colors'

type ObjectsLayerProps = {
    objects: HeapItem[]
}

// Objects and arrays live on one shared layer under all the call layers.
const ObjectsLayer: React.FC<ObjectsLayerProps> = ({ objects }) => (
    <section
        aria-label='Objects'
        className='absolute bottom-4 left-1/2 w-[min(920px,94%)] rounded-2xl border border-slate-200 bg-white/95 p-4 shadow-xl'
        style={{ transform: 'translateX(-50%) translateZ(-40px) rotateX(24deg)', transformOrigin: '50% 100%' }}
    >
        <h3 className='mb-3 text-xs font-semibold uppercase tracking-wide text-slate-400'>Objects · shared by every layer</h3>
        <div className='flex flex-wrap gap-3'>
            {objects.map(object => {
                const color = getObjectColor(object.ref)
                return (
                    <div key={object.ref} className='rounded-xl border-2 bg-white p-2' style={{ borderColor: color }}>
                        <div className='mb-1 flex items-center gap-1.5 text-sm font-semibold' style={{ color }}>
                            <span className='h-2.5 w-2.5 rounded-full' style={{ backgroundColor: color }} />
                            {object.kind}
                        </div>
                        <div className='flex flex-wrap gap-1'>
                            {object.entries.length === 0 && <span className='text-sm text-slate-400'>empty</span>}
                            {object.entries.map(entry => (
                                <div key={entry.key} className='flex flex-col items-center rounded-md border border-slate-200 px-2 py-0.5'>
                                    <span className='font-mono text-xs text-slate-400'>{entry.key}</span>
                                    {entry.ref !== undefined ? (
                                        <span className='h-3 w-3 rounded-full' style={{ backgroundColor: getObjectColor(entry.ref) }} />
                                    ) : (
                                        <span className='font-mono text-sm font-semibold text-slate-800'>{entry.value}</span>
                                    )}
                                </div>
                            ))}
                        </div>
                    </div>
                )
            })}
        </div>
    </section>
)

export default ObjectsLayer
