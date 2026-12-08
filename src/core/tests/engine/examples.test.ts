import fs from 'node:fs'
import path from 'node:path'
import * as ESTree from 'estree'
import { describe, it } from 'vitest'
import { astOf } from '@/utils/ast'
import { getPatternNames } from '@/core/hoisting'
import { expectSameAsNode } from '@/core/tests/run'

// Every example in the app runs like real JavaScript and ends with the same variables.

const EXAMPLES_DIR = path.resolve(__dirname, '../../../examples')

// Examples that use parts of JavaScript the engine cannot run yet.
const NOT_YET = ['class']

const topLevelNames = (code: string) => (astOf(code) as ESTree.Program).body.flatMap(statement => {
    if (statement.type === 'VariableDeclaration') return statement.declarations.flatMap(item => getPatternNames(item.id))
    if (statement.type === 'FunctionDeclaration' && statement.id) return [statement.id.name]
    return []
})

const examples = fs.readdirSync(EXAMPLES_DIR)
    .filter(name => !NOT_YET.includes(name))
    .flatMap(name => fs.readdirSync(path.join(EXAMPLES_DIR, name))
        .filter(file => file.endsWith('.js'))
        .map(file => [name, fs.readFileSync(path.join(EXAMPLES_DIR, name, file), 'utf8')]))

describe('the examples', () => {
    it.each(examples)('%s', (_, code) => {
        expectSameAsNode(code, topLevelNames(code))
    })
})
