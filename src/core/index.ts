import * as ESTree from 'estree'
import { parse } from 'hermes-parser'
import Simulator, { Limits } from '@/core/simulator'
import { ExecStep } from '@/types/simulator'

// The engine, as the rest of the app uses it: code goes in, steps come out.
// A lesson, the voice or a new page needs nothing else from this folder to run a program.

// The code as a tree of parts (ESTree), with its tokens. Throws where the code has a mistake.
export const parseCode = (code: string): ESTree.Program => parse(code, { tokens: true })

// Every step of the program, each with what it changes in memory.
// Throws a LimitError when the run is too long or too big to show.
export const runProgram = (program: ESTree.Program, limits?: Partial<Limits>): ExecStep[] =>
    new Simulator(program, limits).run()

export { LimitError } from '@/core/simulator'
export type { Limit, Limits } from '@/core/simulator'
// What the screen needs for each step: the sentence, the cards, the values that move.
export { buildStepViews, createStepViews, NO_STEP_VIEWS } from '@/core/stepViews'
export type { StepView, StepViews } from '@/core/stepViews'
