import { createContext, useContext } from 'react'
import { Anchor } from '@/core/stepViews'

// While a value is flying to a memory box, the box stays empty until it lands.
export type StageMotion = {
    isFlying: boolean
    targets: Anchor[]
}

export const StageMotionContext = createContext<StageMotion>({ isFlying: false, targets: [] })

export const useIsAwaitingMemoryValue = (layerId: number, name: string) => {
    const { isFlying, targets } = useContext(StageMotionContext)
    return isFlying && targets.some(target => target.place === 'memory' && target.layerId === layerId && target.name === name)
}
