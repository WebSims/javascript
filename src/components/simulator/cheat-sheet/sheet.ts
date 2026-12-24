import CHEAT_SHEET_DATA from './CheatSheetData.json'
import type { Level } from '@/lib/level'

// The cheat sheet as a tree. The data file names every entry by its path, like 'st/dec/var';
// on the page and on the parts of the code the same entry is called 'st-dec-var'.
export type SheetEntry = {
    id: string
    title: string
    // a short name for the button of the entry, a word or two
    label: string
    // a tiny piece of code that shows the entry
    example?: string
    // what a group is, in one sentence for someone who has never coded
    about?: string
    // the same words in the terms of JavaScript, for the advanced level
    advanced: SheetWords
    items: SheetEntry[]
}

export type SheetWords = {
    title: string
    label: string
    about?: string
}

// One small example for every entry that has no entries below it.
const EXAMPLES: Record<string, string> = {
    'st-exp-useful': 'count = count + 1',
    'st-exp-useless': '2 + 2',
    'st-dec-var': 'let count',
    'st-dec-assign': 'let count = 0',
    'st-dec-func': 'function add(a, b) { }',
    'st-dec-class': 'class Cat { }',
    'st-cond-if': 'if (age > 17) { }',
    'st-cond-else': 'if (ok) { } else { }',
    'st-cond-switch': 'switch (color) { }',
    'st-loop-for-3statements': 'for (let i = 0; i < 3; i++) { }',
    'st-loop-for-in': 'for (const key in user) { }',
    'st-loop-for-of': 'for (const item of list) { }',
    'st-loop-while-standard': 'while (count < 3) { }',
    'st-loop-while-dowhile': 'do { } while (count < 3)',
    'st-flow-return': 'return total',
    'st-flow-throw': 'throw new Error("oops")',
    'st-flow-break': 'break',
    'st-flow-continue': 'continue',
    'st-error-trycatch': 'try { } catch (error) { }',
    'st-error-trycatchfinally': 'try { } catch (error) { } finally { }',
    'exp-read-var': 'count',
    'exp-read-prop-static': 'user.name',
    'exp-read-prop-dynamic': 'list[0]',
    'exp-write-var': 'count = 5',
    'exp-write-prop': 'user.name = "Ada"',
    'exp-func': 'add(2, 3)',
    'exp-op-unary': '!done',
    'exp-op-binary': 'a + b',
    'exp-op-ternary': 'ok ? "yes" : "no"',
    'data-number': '42',
    'data-boolean': 'true',
    'data-string': '"hello"',
    'data-null': 'null',
    'data-undefined': 'undefined',
    'data-object': '{ name: "Ada" }',
    'data-array': '[1, 2, 3]',
    'data-function': 'function () { }',
    'data-arrow': '(a) => a * 2',
}

// The short name of every entry, for its button on the ribbon. The title says the whole idea.
const LABELS: Record<string, string> = {
    st: 'Steps',
    'st-exp': 'Run a value',
    'st-exp-useful': 'Has an effect',
    'st-exp-useless': 'No effect',
    'st-dec': 'Make new',
    'st-dec-var': 'Empty variable',
    'st-dec-assign': 'Variable + value',
    'st-dec-func': 'Function',
    'st-dec-class': 'Class',
    'st-cond': 'Choose',
    'st-cond-if': 'If',
    'st-cond-else': 'If / else',
    'st-cond-switch': 'Switch',
    'st-loop': 'Repeat',
    'st-loop-for': 'For',
    'st-loop-for-3statements': 'With a counter',
    'st-loop-for-in': 'Over names (in)',
    'st-loop-for-of': 'Over items (of)',
    'st-loop-while': 'While',
    'st-loop-while-standard': 'Check, then run',
    'st-loop-while-dowhile': 'Run, then check',
    'st-flow': 'Jump out',
    'st-flow-return': 'Return',
    'st-flow-throw': 'Throw',
    'st-flow-break': 'Break',
    'st-flow-continue': 'Continue',
    'st-error': 'Catch errors',
    'st-error-trycatch': 'Try / catch',
    'st-error-trycatchfinally': 'With finally',
    exp: 'Values',
    'exp-read': 'Read',
    'exp-read-var': 'Variable',
    'exp-read-prop': 'Property',
    'exp-read-prop-static': 'By name',
    'exp-read-prop-dynamic': 'By position',
    'exp-write': 'Change',
    'exp-write-var': 'Variable',
    'exp-write-prop': 'Property',
    'exp-func': 'Call',
    'exp-op': 'Work out',
    'exp-op-unary': 'One value',
    'exp-op-binary': 'Two values',
    'exp-op-ternary': 'Pick one',
    data: 'Data',
    'data-number': 'Number',
    'data-boolean': 'True / false',
    'data-string': 'Text',
    'data-null': 'null',
    'data-undefined': 'undefined',
    'data-object': 'Object',
    'data-array': 'Array',
    'data-function': 'Function',
    'data-arrow': 'Arrow',
}

// What each group is.
const ABOUTS: Record<string, string> = {
    st: 'A step does something. The program runs its steps one by one.',
    exp: 'This code works out a value, like 2 + 3 gives 5.',
    data: 'Data is a value written out in the code.',
}

// The advanced level names every entry with the words of JavaScript: a short name for its
// button and, for a kind of code, one sentence. An entry with no sentence uses its name.
// A soft hyphen (\u00AD) lets a long name break on a narrow folded band.
const ADVANCED: Record<string, [label: string, title?: string]> = {
    st: ['Statements'],
    'st-exp': ['Expres\u00ADsion stmt', 'Expression statement'],
    'st-exp-useful': ['Side effect', 'An expression run for its side effect'],
    'st-exp-useless': ['Unused value', 'An expression whose value is discarded'],
    'st-dec': ['Declara\u00ADtions'],
    'st-dec-var': ['No initializer', 'A declaration with no initializer'],
    'st-dec-assign': ['Initializer', 'A declaration with an initializer'],
    'st-dec-func': ['Function decl', 'Function declaration, hoisted whole'],
    'st-dec-class': ['Class decl', 'Class declaration, in the TDZ till run'],
    'st-cond': ['Condi\u00ADtionals'],
    'st-cond-if': ['if', 'Runs a block when the test is truthy'],
    'st-cond-else': ['if…else', 'Runs one of two blocks by a test'],
    'st-cond-switch': ['switch', 'Jumps to the case that is === the value'],
    'st-loop': ['Loops'],
    'st-loop-for': ['for'],
    'st-loop-for-3statements': ['for (;;)', 'Init; test; update, around the body'],
    'st-loop-for-in': ['for…in', 'Iterates the enumerable keys'],
    'st-loop-for-of': ['for…of', 'Iterates the values of an iterable'],
    'st-loop-while': ['while'],
    'st-loop-while-standard': ['while', 'Tests first, then runs the body'],
    'st-loop-while-dowhile': ['do…while', 'Runs the body once, then tests'],
    'st-flow': ['Control flow'],
    'st-flow-return': ['return', 'Pops the frame; the value goes back'],
    'st-flow-throw': ['throw', 'Throws a value up the call stack'],
    'st-flow-break': ['break', 'Exits the nearest loop or switch'],
    'st-flow-continue': ['continue', 'Skips to the next iteration'],
    'st-error': ['Excep\u00ADtions'],
    'st-error-trycatch': ['try…catch', 'Catches an exception from the try block'],
    'st-error-trycatchfinally': ['try…finally', 'finally runs, thrown or not'],
    exp: ['Expressions'],
    'exp-read': ['Access'],
    'exp-read-var': ['Identifier', 'Resolves a name through the scope chain'],
    'exp-read-prop': ['Member'],
    'exp-read-prop-static': ['Dot access', 'Member access by a fixed key: obj.key'],
    'exp-read-prop-dynamic': ['Bracket access', 'Member access by a computed key'],
    'exp-write': ['Assignment'],
    'exp-write-var': ['To identifier', 'Assigns to a binding in scope'],
    'exp-write-prop': ['To member', 'Assigns to a property of a heap object'],
    'exp-func': ['Call', 'Calls a function: a new stack frame'],
    'exp-op': ['Operators'],
    'exp-op-unary': ['Unary', 'An operator with one operand'],
    'exp-op-binary': ['Binary', 'An operator with two operands'],
    'exp-op-ternary': ['Ternary', 'The conditional operator: a ? b : c'],
    data: ['Literals'],
    'data-number': ['number', 'A number literal (a 64-bit float)'],
    'data-boolean': ['boolean', 'A boolean literal'],
    'data-string': ['string', 'A string literal (immutable)'],
    'data-null': ['null', 'null: no object, on purpose'],
    'data-undefined': ['undefined', 'undefined: no value assigned'],
    'data-object': ['Object literal', 'An object literal, made on the heap'],
    'data-array': ['Array literal', 'An array literal, made on the heap'],
    'data-function': ['Function expr', 'A function expression: a closure'],
    'data-arrow': ['Arrow function', 'An arrow function, with lexical this'],
}

const ADVANCED_ABOUTS: Record<string, string> = {
    st: 'A statement is an instruction. It gives no value.',
    exp: 'An expression evaluates to a value.',
    data: 'A literal writes a value out in the code.',
}

const toId = (path: string) => path.replace(/\//g, '-')

const buildEntries = (data: Record<string, string>, parentPath: string | null): SheetEntry[] => {
    const depth = parentPath ? parentPath.split('/').length + 1 : 1
    return Object.keys(data)
        .filter(path => path.split('/').length === depth && (!parentPath || path.startsWith(`${parentPath}/`)))
        .map(path => {
            const id = toId(path)
            const label = LABELS[id] ?? data[path]
            const [advancedLabel, advancedTitle] = ADVANCED[id] ?? [label]
            return {
                id,
                title: data[path],
                label,
                example: EXAMPLES[id],
                about: ABOUTS[id],
                advanced: { label: advancedLabel, title: advancedTitle ?? advancedLabel, about: ADVANCED_ABOUTS[id] },
                items: buildEntries(data, path),
            }
        })
}

// The groups of the cheat sheet (Statements, Expressions, Data), each with its entries.
export const SHEET: SheetEntry[] = buildEntries(CHEAT_SHEET_DATA as Record<string, string>, null)

// An entry and every entry below it, in the order of the sheet.
export const flattenEntries = (entries: SheetEntry[]): SheetEntry[] =>
    entries.flatMap(entry => [entry, ...flattenEntries(entry.items)])

// The words of an entry at a level.
export const getWords = (entry: SheetEntry, level: Level): SheetWords =>
    level === 'advanced' ? entry.advanced : entry
