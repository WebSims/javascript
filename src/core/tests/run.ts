import vm from 'node:vm'
import * as ESTree from 'estree'
import { astOf } from '@/utils/ast'
import Simulator from '@/core/simulator'
import { ExecStep, JSValue } from '@/types/simulator'

export const runEngine = (code: string): ExecStep[] => {
    const ast = astOf(code) as ESTree.Program
    return new Simulator(ast).run()
}

const toPlain = (value: JSValue) => value.type === 'primitive' ? value.value : `ref:${value.ref}`

// Final values of the top-level variables, after the engine runs the code.
export const engineGlobals = (code: string, names: string[]) => {
    const steps = runEngine(code)
    const globalScope = steps[steps.length - 1].memorySnapshot.scopes[0]
    return names.map(name => {
        const variable = globalScope.variables[name]
        return variable ? toPlain(variable.value) : 'missing'
    })
}

// Final values of the same variables, after real JavaScript (Node) runs the code.
export const nodeGlobals = (code: string, names: string[]) =>
    vm.runInNewContext(`${code}\n;[${names.join(', ')}]`) as unknown[]
