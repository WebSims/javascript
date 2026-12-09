import { createContext, useState, useEffect, useRef, useMemo } from "react"
import { astOf } from "@/utils/ast"
import { useCheatSheetHighlighter } from "@/hooks/useCheatSheetHighlighter"
import * as ts from "typescript"
import { ExecStep } from "@/types/simulator"
import * as ESTree from 'estree'
import Simulator from "@/core/simulator"
import { createStepViews, NO_STEP_VIEWS, StepViews } from "@/core/stepViews"

// Represents a single scope's memory (e.g., global, function scope)
// Values can be primitives or references to other objects/arrays/functions

type SimulatorContextType = {
    mode: 'CODE' | 'RUN'
    files: Record<string, string>
    activeFile: string
    changeCurrentFile: (filename: string) => void
    updateFileContent: (filename: string, newContent: string) => void
    setFiles: (files: Record<string, string>) => void
    initializeFiles: (files: Record<string, string>) => void
    astOfCode: ESTree.Program | ts.SourceFile | null
    astError: string | null
    simulatorError: string | null
    steps: ExecStep[]
    stepViews: StepViews
    stepsCode: string
    currentStep: ExecStep | null
    isPlaying: boolean
    togglePlaying: (state?: boolean) => void
    stepForward: () => void
    stepBackward: () => void
    changeStep: (index: number) => void
    resetSimulation: () => void
    resetScrollPosition: () => void
    totalSteps: number
    codeAreaRef: React.RefObject<HTMLDivElement | null>
    cheatSheetRef: React.RefObject<HTMLDivElement | null>
    speed: number
    setSpeed: (speed: number) => void
    highlightedId: string | null
    changeHighlightedId: (id: string) => void
    settings: Record<string, boolean>
    toggleAutoZoom: () => void
}

const SimulatorContext = createContext<SimulatorContextType | undefined>(undefined)

export const SimulatorProvider = ({
    children,
    mode
}: {
    children: React.ReactNode
    mode: 'CODE' | 'RUN'
}) => {

    const [files, setFiles] = useState<Record<string, string>>({ "main.js": "" })
    const [activeFile, setActiveFile] = useState("main.js")
    const [astError, setAstError] = useState<string | null>(null)
    const [simulatorError, setSimulatorError] = useState<string | null>(null)
    const [currentStep, setCurrentExecStep] = useState<ExecStep | null>(null)
    const [isPlaying, setIsPlaying] = useState(false)
    const [speed, setSpeed] = useState(2)
    const [highlightedId, setHighlightedId] = useState<string | null>(null)
    const [settings, setSettings] = useState<Record<string, boolean>>({
        autoSave: true,
        autoZoom: false, // Enable auto zoom by default
    })

    const astChangedRef = useRef(false)
    const previousStepsRef = useRef<ExecStep[]>([])
    const stepsCodeRef = useRef('')

    // Use the cheat sheet highlighter hook
    const { codeAreaRef, cheatSheetRef } = useCheatSheetHighlighter({
        onHighlight: setHighlightedId,
        enabled: mode === 'CODE'
    })

    // Memoize astOfCode based on the current file content
    const astOfCode = useMemo(() => {
        const currentFileContent = files[activeFile] || ""
        try {
            const ast = astOf(currentFileContent)
            if (ast) {
                setAstError(null)
                astChangedRef.current = true
                return ast
            }
            return null
        } catch (error) {
            setAstError(error instanceof Error ? error.message : 'Unknown error')
            return null
        }
    }, [files, activeFile])

    const resetScrollPosition = () => {
        // Reset scroll only for code area
        if (codeAreaRef?.current) {
            const scrollableContainer = codeAreaRef.current.closest('div.w-full.h-full.overflow-auto')
            if (scrollableContainer) {
                scrollableContainer.scrollTop = 0
                scrollableContainer.scrollLeft = 0
            }
        }
    }

    // Memoize steps based on astOfCode and mode - only generate when AST changes and in RUN mode
    const steps = useMemo(() => {
        if (mode === 'RUN' && astOfCode && astChangedRef.current) {
            try {
                const simulator = new Simulator(astOfCode as ESTree.Program)
                const newSteps = simulator.run()
                stepsCodeRef.current = files[activeFile] || ''
                console.log('Generated steps:', newSteps.length, 'First step:', newSteps[0], 'Steps:', newSteps)
                setCurrentExecStep(newSteps[0])
                setSimulatorError(null)
                astChangedRef.current = false
                previousStepsRef.current = newSteps
                resetScrollPosition()
                return newSteps
            } catch (error) {
                console.error('Simulator error:', error)
                setSimulatorError(error instanceof Error ? error.message : 'Unknown error')
                return []
            }
        }
        // Return previous steps if AST hasn't changed or we're in CODE mode
        return previousStepsRef.current
    }, [mode, astOfCode])

    // Beginner view of each step: layers, memory and one sentence (from the code the steps came from).
    // The view of a step is built when it is shown, so a step that can't be drawn shows nothing.
    const stepViews = useMemo((): StepViews => {
        if (steps.length === 0) return NO_STEP_VIEWS
        const guard = <Args extends unknown[], Result>(build: (...args: Args) => Result) => (...args: Args) => {
            try {
                return build(...args)
            } catch (error) {
                console.error('Step view error:', error)
                return undefined
            }
        }
        const views = guard(createStepViews)(steps, stepsCodeRef.current)
        return views ? { ...views, at: guard(views.at), lastOf: guard(views.lastOf) } : NO_STEP_VIEWS
    }, [steps])

    // Memoize totalSteps based on steps
    const totalSteps = useMemo(() => steps.length, [steps])

    const initializeFiles = (files: Record<string, string>) => {
        setFiles(files)
        const fileNames = Object.keys(files)
        const mainFile = fileNames.find(filename => filename.includes('main.js')) || fileNames[0]
        setActiveFile(mainFile)
    }

    const updateFileContent = (filename: string, newContent: string) => {
        const newFiles = { ...files, [filename]: newContent }
        setFiles(newFiles)
    }

    const togglePlaying = (state?: boolean) => {
        if (state !== undefined) {
            setIsPlaying(state)
        } else {
            setIsPlaying(!isPlaying)
        }
    }

    const stepForward = () => {
        const currentIndex = currentStep?.index ?? -1
        if (currentIndex < totalSteps - 1) {
            const nextIndex = currentIndex + 1
            changeStep(nextIndex)
        } else {
            setIsPlaying(false)
        }
    }

    const stepBackward = () => {
        const currentIndex = currentStep?.index ?? 0
        if (currentIndex > 0) {
            const prevIndex = currentIndex - 1
            changeStep(prevIndex)
        }
    }

    const changeStep = (index: number) => {
        if (index >= 0 && index < totalSteps) {
            setCurrentExecStep(steps[index])
        }
    }


    const resetSimulation = () => {
        changeStep(0)
        togglePlaying(false)
    }

    useEffect(() => {
        let interval: NodeJS.Timeout | undefined

        if (isPlaying && totalSteps > 0) {
            interval = setInterval(() => {
                stepForward()
            }, 1000 / speed)
        } else {
            if (isPlaying) setIsPlaying(false)
        }

        return () => {
            if (interval) clearInterval(interval)
        }
    }, [isPlaying, speed, currentStep, totalSteps])

    const changeHighlightedId = (id: string) => {
        setHighlightedId(id)
    }

    const changeCurrentFile = (filename: string) => {
        setActiveFile(filename)
    }

    const toggleAutoZoom = () => {
        setSettings(prev => ({
            ...prev,
            autoZoom: !prev.autoZoom
        }))
    }

    return (
        <SimulatorContext.Provider
            value={{
                mode,
                files,
                activeFile,
                changeCurrentFile,
                updateFileContent,
                setFiles,
                initializeFiles,
                astOfCode,
                astError,
                simulatorError,
                steps,
                stepViews,
                stepsCode: stepsCodeRef.current,
                currentStep,
                isPlaying,
                togglePlaying,
                stepForward,
                stepBackward,
                changeStep,
                resetSimulation,
                resetScrollPosition,
                totalSteps,
                codeAreaRef,
                cheatSheetRef,
                speed,
                setSpeed,
                highlightedId,
                changeHighlightedId,
                settings,
                toggleAutoZoom,
            }}
        >
            {children}
        </SimulatorContext.Provider >
    )
}

export default SimulatorContext