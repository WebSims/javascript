import React, { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { useLevel } from '@/hooks/useLevel'
import { usePageTitle } from '@/hooks/usePageTitle'
import * as ESTree from 'estree'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { cn } from '@/lib/utils'
import { buildStepViews, parseCode, runProgram as runEngine } from '@/core'
import CodeView from '@/components/code-view/CodeView'
import StepCut from '@/components/code-view/StepCut'
import { getKind } from '@/components/code-view/kinds'
import { RangedNode, collectNodes } from '@/components/code-view/source'
import { findRuns, getProgramState } from '@/components/code-view/state'
import '@fontsource/jetbrains-mono/latin-500.css'
import '@fontsource/jetbrains-mono/latin-700.css'

const exampleFiles = import.meta.glob('/src/examples/**/*.js', { query: '?raw', import: 'default', eager: true }) as Record<string, string>

const EXAMPLES = Object.entries(exampleFiles)
    .map(([path, code]) => ({ id: path.split('/')[3], code }))
    .sort((a, b) => a.id.localeCompare(b.id))

const DEFAULT_EXAMPLE = 'fibonacci'

type Program = {
    ast: ESTree.Program | null
    error: string | null
}

const parse = (code: string): Program => {
    try {
        return { ast: parseCode(code), error: null }
    } catch (error) {
        return { ast: null, error: error instanceof Error ? error.message : String(error) }
    }
}

const runProgram = (ast: ESTree.Program, code: string) => {
    try {
        // This page builds the view of every step at once, so it takes short runs only.
        const steps = runEngine(ast, { maxSteps: 20000 })
        return { steps, views: buildStepViews(steps, code) }
    } catch {
        return null
    }
}

// The part the steps open on: the busiest line, like `return fib(n - 1) + fib(n - 2)`.
const pickFirst = (nodes: RangedNode[], code: string) =>
    nodes.find(node => node.type === 'ReturnStatement' && /[-+*/]/.test(code.slice(...node.range)))
    ?? nodes.find(node => node.type === 'VariableDeclaration')
    ?? nodes.find(node => node.type.endsWith('Statement'))
    ?? null

type SectionProps = {
    title: string
    note: string
    className?: string
    children: React.ReactNode
}

const Section: React.FC<SectionProps> = ({ title, note, className, children }) => (
    <section className={cn('rounded-2xl border border-slate-200 bg-white p-4 lg:p-5', className)}>
        <h2 className='text-base font-semibold text-slate-900'>{title}</h2>
        <p className='mb-3 text-sm text-slate-500'>{note}</p>
        {children}
    </section>
)

// A page for the parts of the code: each part on its own, all of them together, and any part
// across the steps it takes. It shows that the parts work alone and combined.
const PartsPage: React.FC = () => {
    usePageTitle('Parts of the code')
    const { level } = useLevel()
    const [exampleId, setExampleId] = useState(DEFAULT_EXAMPLE)
    const code = EXAMPLES.find(example => example.id === exampleId)?.code ?? ''
    const { ast, error } = useMemo(() => parse(code), [code])
    const run = useMemo(() => (ast ? runProgram(ast, code) : null), [ast, code])
    const nodes = useMemo<RangedNode[]>(() => (ast ? collectNodes(ast as unknown as RangedNode).filter(node => node.type !== 'Program') : []), [ast])

    // One part of each type, in the order the code is written: the first one that runs, so
    // its card can show its steps, or else the first one.
    const samples = useMemo(() => {
        const byType = new Map<string, RangedNode>()
        for (const node of nodes) {
            const current = byType.get(node.type)
            const hasRuns = run ? findRuns(run.steps, node.range).length > 0 : false
            if (!current || (hasRuns && !(run && findRuns(run.steps, current.range).length > 0))) byType.set(node.type, node)
        }
        return [...byType.values()].sort((a, b) => a.range[0] - b.range[0])
    }, [nodes, run])

    const [picked, setPicked] = useState<RangedNode | null>(null)
    const [runIndex, setRunIndex] = useState(0)
    const [stepIndex, setStepIndex] = useState<number | null>(null)

    const shownPart = picked && nodes.includes(picked) ? picked : pickFirst(nodes, code)
    const runs = run && shownPart ? findRuns(run.steps, shownPart.range) : []
    const shownRun = Math.min(runIndex, Math.max(runs.length - 1, 0))
    const lastStep = run ? run.steps.length - 1 : 0
    const shownStep = Math.min(stepIndex ?? lastStep, lastStep)
    const programState = useMemo(() => (run?.views[shownStep] ? getProgramState(run.views[shownStep]) : null), [run, shownStep])

    const handlePick = (node: RangedNode) => {
        setPicked(node)
        setRunIndex(0)
    }

    const handleExampleChange = (event: React.ChangeEvent<HTMLSelectElement>) => {
        setExampleId(event.target.value)
        setPicked(null)
        setRunIndex(0)
        setStepIndex(null)
    }

    return (
        <div className='min-h-screen bg-slate-50 text-slate-800'>
            <header className='sticky top-0 z-30 flex flex-wrap items-center gap-3 border-b border-slate-200 bg-white/90 px-4 py-3 backdrop-blur-sm lg:px-6'>
                <Link to={`/examples/${exampleId}`} className='text-sm text-slate-500 hover:text-slate-900'>← Simulator</Link>
                <h1 className='text-lg font-semibold'>Parts of the code</h1>
                <label className='ml-auto flex items-center gap-2 text-sm text-slate-500'>
                    Example
                    <select value={exampleId} onChange={handleExampleChange} className='rounded-md border border-slate-300 bg-white px-2 py-1 text-slate-800'>
                        {EXAMPLES.map(example => <option key={example.id} value={example.id}>{example.id}</option>)}
                    </select>
                </label>
            </header>

            <main className='mx-auto flex max-w-7xl flex-col gap-4 p-4 lg:p-6'>
                {error && <p className='rounded-lg bg-rose-50 px-4 py-2 text-sm text-rose-700'>{error}</p>}

                {ast && (
                    <div className='grid gap-4 lg:grid-cols-2'>
                        <Section title='All together' note='The whole program, built from the parts below. Click any part to see its steps.' className='lg:sticky lg:top-20 lg:self-start'>
                            <div className='overflow-x-auto pb-4'>
                                <CodeView code={code} node={ast} picked={shownPart ? { range: shownPart.range, type: shownPart.type } : null} onPick={handlePick} />
                            </div>
                        </Section>

                        <Section
                            title='Its steps'
                            note={shownPart ? `${getKind(shownPart).label[level]}, one line per change.` : 'Pick a part on the left.'}
                        >
                            {!run && <p className='text-sm text-slate-500'>This example does not run yet, so it has no steps.</p>}
                            {run && shownPart && (
                                <>
                                    {runs.length > 1 && (
                                        <div className='mb-2 flex items-center gap-2 text-sm text-slate-500'>
                                            <button
                                                type='button'
                                                aria-label='Previous time it runs'
                                                className='rounded-md p-1 hover:bg-slate-100 disabled:opacity-30'
                                                disabled={shownRun === 0}
                                                onClick={() => setRunIndex(shownRun - 1)}
                                            >
                                                <ChevronLeft className='h-4 w-4' />
                                            </button>
                                            Runs {runs.length} times. This is time {shownRun + 1}.
                                            <button
                                                type='button'
                                                aria-label='Next time it runs'
                                                className='rounded-md p-1 hover:bg-slate-100 disabled:opacity-30'
                                                disabled={shownRun >= runs.length - 1}
                                                onClick={() => setRunIndex(shownRun + 1)}
                                            >
                                                <ChevronRight className='h-4 w-4' />
                                            </button>
                                        </div>
                                    )}
                                    <StepCut code={code} node={shownPart} steps={run.steps} views={run.views} run={shownRun} />
                                </>
                            )}
                        </Section>
                    </div>
                )}

                {ast && run && programState && (
                    <Section title='The whole program at one step' note='All the parts together, showing the values they have at this step.'>
                        <div className='mb-3 flex items-center gap-3'>
                            <input
                                type='range'
                                min={0}
                                max={lastStep}
                                value={shownStep}
                                aria-label='Step'
                                className='flex-1 accent-amber-500'
                                onChange={event => setStepIndex(Number(event.target.value))}
                            />
                            <span className='whitespace-nowrap text-right font-code text-xs text-slate-500'>step {shownStep + 1} / {lastStep + 1}</span>
                        </div>
                        <p className='mb-2 min-h-5 text-sm text-slate-600'>{run.views[shownStep]?.sentence}</p>
                        <div className='overflow-x-auto pt-2'>
                            <CodeView code={code} node={ast} state={programState} />
                        </div>
                    </Section>
                )}

                {ast && (
                    <Section title='Every part on its own' note='One component per type of part. Each one draws itself and the parts inside it. Click one to see its steps.'>
                        <ul className='grid gap-3 sm:grid-cols-2 lg:grid-cols-3'>
                            {samples.map(node => (
                                <li key={`${node.type}-${node.range.join(':')}`}>
                                    <button
                                        type='button'
                                        onClick={() => handlePick(node)}
                                        className={cn(
                                            'flex h-full w-full flex-col gap-1 rounded-xl border p-3 text-left transition-colors hover:border-sky-300',
                                            shownPart === node ? 'border-amber-400 bg-amber-50/60' : 'border-slate-200 bg-white',
                                        )}
                                    >
                                        <span className='text-sm font-medium text-slate-900'>{getKind(node).label[level]}</span>
                                        <span className='font-code text-[11px] text-slate-500'>{node.type}</span>
                                        <span className='max-h-48 overflow-hidden pb-4'>
                                            <CodeView code={code} node={node} className='text-[13px] leading-6' />
                                        </span>
                                    </button>
                                </li>
                            ))}
                        </ul>
                    </Section>
                )}
            </main>
        </div>
    )
}

export default PartsPage
