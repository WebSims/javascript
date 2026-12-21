import * as ESTree from 'estree'
import Simulator, { Host, Limits } from '@/core/simulator'
import { ExecStep } from '@/core/types'

// The engine, as the rest of the app uses it: code goes in, steps come out.
// A lesson, the voice or a new page needs nothing else from this folder to run a program.

// The code as a tree of parts (ESTree), with its tokens. Throws where the code has a mistake.
export { parseCode } from '@/core/parse'

// Every step of the program, each with what it changes in memory.
// Throws a LimitError when the run is too long or too big to show, and a CannotRunError at
// code the simulator does not run, like an import.
// `host` answers the boxes of prompt() and confirm(). Without it they are closed with OK.
export const runProgram = (program: ESTree.Program, limits?: Partial<Limits>, host?: Host): ExecStep[] =>
    new Simulator(program, limits, host).run()

export { CannotRunError, LimitError } from '@/core/simulator'
export type { Host, Limit, Limits } from '@/core/simulator'
// What the screen needs for each step: the sentence, the cards, the values that move.
export { buildStepViews, createStepViews, NO_STEP_VIEWS } from '@/core/stepViews'
export type { StepView, StepViews } from '@/core/stepViews'
