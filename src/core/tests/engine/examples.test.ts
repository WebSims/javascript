import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { parseCode } from '@/core'
import { getPatternNames } from '@/core/hoisting'
import { expectSameAsModule, expectSameAsNode, runEngine } from '@/core/tests/run'

// Every example in the app runs like real JavaScript and ends with the same variables.

const EXAMPLES_DIR = path.resolve(__dirname, '../../../examples')

// Examples that use parts of JavaScript the engine cannot run yet.
const NOT_YET: string[] = []

const topLevelNames = (code: string) => parseCode(code).body.flatMap(statement => {
    if (statement.type === 'VariableDeclaration') return statement.declarations.flatMap(item => getPatternNames(item.id))
    if (statement.type === 'FunctionDeclaration' && statement.id) return [statement.id.name]
    return []
})

const examples = fs.readdirSync(EXAMPLES_DIR)
    .filter(name => !NOT_YET.includes(name))
    .flatMap(name => fs.readdirSync(path.join(EXAMPLES_DIR, name))
        .filter(file => file.endsWith('.js'))
        .map(file => [name, fs.readFileSync(path.join(EXAMPLES_DIR, name, file), 'utf8')]))

// Programs that were examples once. They walk through odd corners of the language, which is
// good for the engine and hard on a beginner, so the menu got easier ones in their place.
const PROGRAMS_DIR = path.resolve(__dirname, '../programs')

const programs = fs.readdirSync(PROGRAMS_DIR)
    .filter(file => file.endsWith('.js'))
    .map(file => [file, fs.readFileSync(path.join(PROGRAMS_DIR, file), 'utf8')])

// Examples with an await at the top level: Node runs them inside a function, so the printed
// lines are compared and not the variables.
const WITH_AWAIT = ['await-main', 'for-await', 'async-generator']

// Examples that never end, to show what a program does then: Node would run them forever. The
// simulator stops them, since no round changes anything.
const NEVER_END = ['endless-loop']

describe('the examples', () => {
    it.each(examples)('%s', (name, code) => {
        if (NEVER_END.includes(name)) expect(runEngine(code).pop()?.stopped?.reason).toBe('same')
        else if (WITH_AWAIT.includes(name)) expectSameAsModule(code)
        else expectSameAsNode(code, topLevelNames(code))
    })
})

describe('the programs that were examples', () => {
    it.each(programs)('%s', (_, code) => {
        expectSameAsNode(code, topLevelNames(code))
    })
})
