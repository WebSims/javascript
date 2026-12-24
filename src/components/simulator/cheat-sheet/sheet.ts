import CHEAT_SHEET_DATA from './CheatSheetData.json'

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
    items: SheetEntry[]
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
    st: 'Statements',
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
    exp: 'Expressions',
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
    st: 'A statement is one step of the program. It does something.',
    exp: 'An expression is code that gives a value.',
    data: 'Data is a value written out in the code.',
}

const toId = (path: string) => path.replace(/\//g, '-')

const buildEntries = (data: Record<string, string>, parentPath: string | null): SheetEntry[] => {
    const depth = parentPath ? parentPath.split('/').length + 1 : 1
    return Object.keys(data)
        .filter(path => path.split('/').length === depth && (!parentPath || path.startsWith(`${parentPath}/`)))
        .map(path => {
            const id = toId(path)
            return { id, title: data[path], label: LABELS[id] ?? data[path], example: EXAMPLES[id], about: ABOUTS[id], items: buildEntries(data, path) }
        })
}

// The groups of the cheat sheet (Statements, Expressions, Data), each with its entries.
export const SHEET: SheetEntry[] = buildEntries(CHEAT_SHEET_DATA as Record<string, string>, null)

// An entry and every entry below it, in the order of the sheet.
export const flattenEntries = (entries: SheetEntry[]): SheetEntry[] =>
    entries.flatMap(entry => [entry, ...flattenEntries(entry.items)])
