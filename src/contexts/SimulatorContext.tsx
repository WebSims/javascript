import { createContext, useState, useEffect, useRef, useMemo } from "react"
import { astOf } from "@/utils/ast"
import { useCheatSheetHighlighter } from "@/hooks/useCheatSheetHighlighter"
import * as ts from "typescript"
import { ExecStep } from "@/types/simulator"
import * as ESTree from 'estree'
import Simulator from "@/core/simulator"
import { createStepViews, NO_STEP_VIEWS, StepViews } from "@/core/stepViews"
import { getStepOut, getStepOver } from "@/core/runTree"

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
    // true from the moment a program is about to run until its steps are there
    isRunning: boolean
    steps: ExecStep[]
    stepViews: StepViews
    stepsCode: string
    currentStep: ExecStep | null
    isPlaying: boolean
    togglePlaying: (state?: boolean) => void
    stepForward: () => void
    stepBackward: () => void
    // the next step, with a call that it makes played as one step
    stepOver: () => void
    // on to where the call that runs now gives its answer back
    stepOut: () => void
    changeStep: (index: number) => void
    // The last step that can be shown for now, or null. A lesson holds the run there until its
    // question is answered.
    stepLimit: number | null
    setStepLimit: (index: number | null) => void
    // how many times a step past the limit was asked for
    limitHits: number
    // While the player is held, it does not move on by itself: the voice holds it until the
    // sentence of the step has been said.
    holdPlayer: (isHeld: boolean) => void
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

// The steps of a program and the code they came from.
type Run = {
    steps: ExecStep[]
    code: string
}

const NO_RUN: Run = { steps: [], code: '' }

// how long the player waits after the voice lets it go, in milliseconds
const AFTER_HOLD = 250

// Calls back once the page has been painted, so that what is on it now is seen during slow work.
// A page in the background is not painted: there the callback comes after a short wait.
const afterPaint = (callback: () => void) => {
    let timer = setTimeout(() => {
        cancelAnimationFrame(frame)
        callback()
    }, 300)
    const frame = requestAnimationFrame(() => {
        clearTimeout(timer)
        timer = setTimeout(callback, 0)
    })
    return () => {
        cancelAnimationFrame(frame)
        clearTimeout(timer)
    }
}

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
    const [run, setRun] = useState<Run>(NO_RUN)
    // the program that is about to run
    const [pending, setPending] = useState<ESTree.Program | null>(null)
    const [currentStep, setCurrentExecStep] = useState<ExecStep | null>(null)
    const [isPlaying, setIsPlaying] = useState(false)
    const [speed, setSpeed] = useState(2)
    const [stepLimit, setStepLimit] = useState<number | null>(null)
    const [limitHits, setLimitHits] = useState(0)
    const [isHeld, setIsHeld] = useState(false)
    const wasHeldRef = useRef(false)
    const [highlightedId, setHighlightedId] = useState<string | null>(null)
    const [settings, setSettings] = useState<Record<string, boolean>>({
        autoSave: true,
        autoZoom: false, // Enable auto zoom by default
    })

    // the program the steps were made from
    const ranRef = useRef<ESTree.Program | null>(null)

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

    // The steps are made when the AST changes, and only in RUN mode. A long program keeps the
    // page busy while it runs (a million steps take about a second), so the page first shows
    // that it is running, and the run starts once that is painted.
    useEffect(() => {
        const isDue = mode === 'RUN' && astOfCode && astOfCode !== ranRef.current
        setPending(isDue ? astOfCode as ESTree.Program : null)
    }, [mode, astOfCode])

    useEffect(() => {
        if (!pending) return
        return afterPaint(() => {
            try {
                const newSteps = new Simulator(pending).run()
                setRun({ steps: newSteps, code: files[activeFile] || '' })
                setCurrentExecStep(newSteps[0])
                setSimulatorError(null)
                ranRef.current = pending
                resetScrollPosition()
            } catch (error) {
                console.error('Simulator error:', error)
                setSimulatorError(error instanceof Error ? error.message : 'Unknown error')
                setRun(NO_RUN)
                setCurrentExecStep(null)
            }
            // Another program may be waiting by now.
            setPending(now => now === pending ? null : now)
        })
    }, [pending])

    const { steps } = run

    // Beginner view of each step: layers, memory and one sentence (from the code the steps came from).
    // The view of a step is built when it is shown, so a step that can't be drawn shows nothing.
    const stepViews = useMemo((): StepViews => {
        const { steps, code } = run
        if (steps.length === 0) return NO_STEP_VIEWS
        const guard = <Args extends unknown[], Result>(build: (...args: Args) => Result) => (...args: Args) => {
            try {
                return build(...args)
            } catch (error) {
                console.error('Step view error:', error)
                return undefined
            }
        }
        const views = guard(createStepViews)(steps, code)
        return views ? { ...views, at: guard(views.at), lastOf: guard(views.lastOf) } : NO_STEP_VIEWS
    }, [run])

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
        if (index < 0 || index >= totalSteps) return
        if (stepLimit !== null && index > stepLimit) {
            // held at the limit: the player stops there
            setLimitHits(hits => hits + 1)
            setIsPlaying(false)
            setCurrentExecStep(steps[stepLimit])
            return
        }
        setCurrentExecStep(steps[index])
    }

    const stepOver = () => {
        if (currentStep) changeStep(getStepOver(stepViews, currentStep.index))
    }

    const stepOut = () => {
        if (currentStep) changeStep(getStepOut(stepViews, currentStep.index))
    }

    const resetSimulation = () => {
        changeStep(0)
        togglePlaying(false)
    }

    // The player moves on at its own pace. After the voice has held it, the next step comes
    // sooner: the sentence was the wait.
    useEffect(() => {
        if (!isPlaying) return
        if (totalSteps === 0) {
            setIsPlaying(false)
            return
        }
        if (isHeld) {
            wasHeldRef.current = true
            return
        }
        const pace = 1000 / speed
        const interval = setInterval(() => {
            wasHeldRef.current = false
            stepForward()
        }, wasHeldRef.current ? Math.min(pace, AFTER_HOLD) : pace)

        return () => clearInterval(interval)
    }, [isPlaying, speed, currentStep, totalSteps, isHeld])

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
                isRunning: pending !== null,
                steps,
                stepViews,
                stepsCode: run.code,
                currentStep,
                isPlaying,
                togglePlaying,
                stepForward,
                stepBackward,
                stepOver,
                stepOut,
                changeStep,
                stepLimit,
                setStepLimit,
                limitHits,
                holdPlayer: setIsHeld,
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