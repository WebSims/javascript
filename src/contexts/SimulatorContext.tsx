import { createContext, useRef, useState } from 'react'
import { useFiles } from '@/contexts/simulator/useFiles'
import { usePlayback } from '@/contexts/simulator/usePlayback'
import { useRun } from '@/contexts/simulator/useRun'

type Mode = 'CODE' | 'RUN'

// Everything the simulator shares with its screens, in three parts:
// the files of the editor, the run of the program, and the player that walks through its steps.
type SimulatorContextType =
    & { mode: Mode }
    & Omit<ReturnType<typeof useFiles>, 'code'>
    & ReturnType<typeof useRun>
    & ReturnType<typeof usePlayback>
    & {
        // the code as parts, on the right side of code mode
        codeAreaRef: React.RefObject<HTMLDivElement | null>
        settings: Record<string, boolean>
    }

const SimulatorContext = createContext<SimulatorContextType | undefined>(undefined)

export const SimulatorProvider = ({ children, mode }: { children: React.ReactNode, mode: Mode }) => {
    const [settings] = useState<Record<string, boolean>>({ autoSave: true })
    const codeAreaRef = useRef<HTMLDivElement>(null)

    // A new run shows the code parts from their top.
    const resetScrollPosition = () => {
        const scrollableContainer = codeAreaRef.current?.closest('.overflow-auto')
        if (!scrollableContainer) return
        scrollableContainer.scrollTop = 0
        scrollableContainer.scrollLeft = 0
    }

    const { code, ...files } = useFiles()
    const run = useRun({ mode, program: files.astOfCode, code, onRun: resetScrollPosition })
    const playback = usePlayback(run.steps, run.stepViews)

    return (
        <SimulatorContext.Provider value={{ mode, ...files, ...run, ...playback, codeAreaRef, settings }}>
            {children}
        </SimulatorContext.Provider>
    )
}

export default SimulatorContext
