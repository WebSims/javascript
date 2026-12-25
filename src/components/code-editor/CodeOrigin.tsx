import React, { useSyncExternalStore } from 'react'
import { Undo2Icon } from 'lucide-react'
import { useCodeAddress } from '@/hooks/useCodeAddress'
import { useSimulatorStore } from '@/hooks/useSimulatorStore'
import { hasEarlierFiles, restoreEarlierFiles, subscribeEarlier } from '@/lib/storage'

// Says that the learner's own code is kept. A change to an example or a shared program makes it
// the learner's own code; the program it takes the place of can be brought back from here.
const CodeOrigin: React.FC = () => {
    const { isOwn } = useCodeAddress()
    const { initializeFiles } = useSimulatorStore()
    const hasEarlier = useSyncExternalStore(subscribeEarlier, hasEarlierFiles, () => false)

    const handleRestore = () => {
        const files = restoreEarlierFiles()
        if (files) initializeFiles(files)
    }

    if (!isOwn) return null

    if (hasEarlier) {
        return (
            <button
                type='button'
                onClick={handleRestore}
                aria-description='A change to an example or a shared program took the place of your code. This brings it back.'
                className='ml-auto mr-1.5 flex min-w-0 items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-200 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-blue-600'
            >
                <Undo2Icon aria-hidden='true' className='h-3.5 w-3.5 flex-none' />
                <span className='truncate'>Bring back my earlier code</span>
            </button>
        )
    }

    return <p className='ml-auto min-w-0 truncate px-3 text-xs text-slate-500'>Kept on this device</p>
}

export default CodeOrigin
