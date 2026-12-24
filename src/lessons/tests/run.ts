import { parseCode, runProgram } from '@/sim/engine'
import type { ExecStep, Host, Limits } from '@/sim/engine'

// Every step of a program, as a lesson's run has them.
export const runEngine = (code: string, limits?: Partial<Limits>, host?: Host): ExecStep[] =>
    runProgram(parseCode(code), limits, host)
