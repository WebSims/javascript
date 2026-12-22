// The names the editor offers while someone types: the ones this simulator has, and no others.
//
// The simulator runs JavaScript on its own, without a web page. So the list holds the names
// the engine knows (console, Math, the methods of lists and of text), taken from the engine's
// own tables, plus the words of the language and the names the learner made. Names of a web
// page like document or window are not in it: they would end in "is not defined".
import { syntaxTree } from '@codemirror/language'
import type { EditorState } from '@codemirror/state'
import type { Completion, CompletionContext, CompletionResult } from '@codemirror/autocomplete'
import type { SyntaxNode } from '@lezer/common'
import { BUILTIN_FUNCTIONS, BUILTIN_OBJECTS } from '@/core/builtins'

// One plain sentence for the names a beginner meets first. It shows beside the name.
export const CONSOLE_NOTES: Record<string, string> = {
    log: 'Prints the values.',
    info: 'Prints the values as a note.',
    warn: 'Prints the values as a warning.',
    error: 'Prints the values as an error. The program goes on.',
    debug: 'Prints the values, like console.log.',
    dir: 'Prints a value with everything inside it.',
    table: 'Prints a list or an object as a table.',
    group: 'Starts a group: what is printed next is moved in.',
    groupCollapsed: 'Starts a group, like console.group.',
    groupEnd: 'Ends the group that console.group started.',
    count: 'Prints how many times it was called with this label.',
    countReset: 'Sets the count of this label back to zero.',
    assert: 'Prints the values only when the check is false.',
    time: 'Starts a stopwatch with this label.',
    timeEnd: 'Stops the stopwatch and prints its time.',
    timeLog: 'Prints the time of the stopwatch, which keeps running.',
    clear: 'Clears what was printed.',
}

export const HOST_NOTES: Record<string, string> = {
    console: 'Prints values, so you can see them: console.log(value).',
    alert: 'Prints a message. In a browser it shows a box on top of the page.',
    setTimeout: 'Calls a function once, later: setTimeout(callback, milliseconds).',
    setInterval: 'Calls a function again and again: setInterval(callback, milliseconds).',
    clearTimeout: 'Stops a timer that setTimeout started.',
    clearInterval: 'Stops a timer that setInterval started.',
    queueMicrotask: 'Calls a function right after the code that is running now.',
    structuredClone: 'Makes a full copy of a value, with everything inside it.',
    Math: 'Math with numbers: Math.round, Math.max, Math.random and more.',
    JSON: 'Turns values into text and back: JSON.stringify, JSON.parse.',
}

// prompt and confirm run, but here they always answer "Cancel", so the editor does not offer them.
export const LEFT_OUT = ['prompt', 'confirm']

// The words of the language. function, if, for, while, do, class and try are not here: they
// come from the editor's list of shapes, which writes the whole shape (see editorSetup.ts).
const KEYWORDS = [
    'let', 'const', 'var', 'return', 'else', 'break', 'continue', 'switch', 'case', 'default',
    'true', 'false', 'null', 'undefined', 'new', 'extends', 'this', 'super', 'typeof', 'instanceof', 'in', 'of',
    'catch', 'finally', 'throw', 'async', 'await', 'yield', 'delete', 'static',
]

const isName = (name: string) => /^[A-Za-z_$][\w$]*$/.test(name)

const objects = new Map(BUILTIN_OBJECTS.map(object => [object.name, object]))
const functions = new Map(BUILTIN_FUNCTIONS.map(fn => [fn.name, fn]))

// What kind of value a prototype of the engine stands for, in the words of the app.
const KINDS: Record<string, string> = {
    'Array.prototype': 'list',
    'String.prototype': 'text',
    'Number.prototype': 'number',
    'Map.prototype': 'Map',
    'Set.prototype': 'Set',
    'Date.prototype': 'date',
    'Promise.prototype': 'promise',
    'RegExp.prototype': 'pattern',
}

// Properties that are values, not methods: the engine keeps them outside its method tables.
const OWN_VALUES: Record<string, string[]> = {
    'Array.prototype': ['length'],
    'String.prototype': ['length'],
}

// console.log is the one a beginner needs: it leads its list.
const method = (label: string, detail: string | undefined, info?: string): Completion => ({ label, type: 'method', detail, info, boost: label === 'log' ? 1 : 0 })
const value = (label: string, detail: string | undefined): Completion => ({ label, type: 'property', detail })

// Every name after the dot of `holder.`: the methods and values the engine has for it.
export const getMembers = (holder: string): Completion[] => {
    const object = objects.get(holder)
    const fn = functions.get(holder)
    if (!object && !fn) return []
    // the kind of value stands beside each name: "list", "text". The console needs none.
    const detail = holder === 'console' ? undefined : KINDS[holder] ?? holder.replace('.prototype', '')
    const notes = holder === 'console' ? CONSOLE_NOTES : {}
    const methods = [...(object?.methods ?? []), ...(fn?.methods ?? [])].filter(isName)
    const values = [...Object.keys(object?.values ?? {}), ...Object.keys(fn?.values ?? {}), ...(object?.getters ?? []), ...(OWN_VALUES[holder] ?? [])].filter(isName)
    return [
        ...methods.map(name => method(name, detail, notes[name])),
        ...values.map(name => value(name, detail)),
    ]
}

// The names that can stand on their own: what the engine has before any code runs.
export const GLOBAL_NAMES: Completion[] = [
    ...BUILTIN_OBJECTS.filter(object => isName(object.name) && object.name !== 'globalThis').map(object => ({ label: object.name, type: 'variable', info: HOST_NOTES[object.name], boost: object.name === 'console' ? 2 : 0 })),
    ...BUILTIN_FUNCTIONS.filter(fn => isName(fn.name) && !LEFT_OUT.includes(fn.name)).map(fn => ({ label: fn.name, type: /^[A-Z]/.test(fn.name) ? 'class' : 'function', info: HOST_NOTES[fn.name] })),
    ...KEYWORDS.map(label => ({ label, type: 'keyword' })),
]

type Kind = string | { own: string[] } | null

// The prototype of the value a piece of code makes, when the code says it outright.
const getMadeKind = (node: SyntaxNode | null, state: EditorState): Kind => {
    if (!node) return null
    if (node.name === 'ArrayExpression') return 'Array.prototype'
    if (node.name === 'String' || node.name === 'TemplateString') return 'String.prototype'
    if (node.name === 'Number') return 'Number.prototype'
    if (node.name === 'RegExp') return 'RegExp.prototype'
    if (node.name === 'NewExpression') {
        const made = node.getChild('VariableName')
        const name = made ? state.sliceDoc(made.from, made.to) : ''
        return objects.has(`${name}.prototype`) ? `${name}.prototype` : null
    }
    if (node.name === 'ObjectExpression') {
        const own = node.getChildren('Property')
            .map(property => property.getChild('PropertyDefinition'))
            .flatMap(key => (key ? [state.sliceDoc(key.from, key.to)] : []))
        return { own }
    }
    return null
}

// What the variable `name` was given where it was made, looking at the code above `before`.
const getVariableKind = (name: string, before: number, state: EditorState): Kind => {
    let made: SyntaxNode | null = null
    syntaxTree(state).iterate({
        to: before,
        enter: node => {
            if (node.name !== 'VariableDefinition' || state.sliceDoc(node.from, node.to) !== name) return
            // `let name = <value>`: the value stands after the equals sign
            const equals = node.node.nextSibling
            made = equals?.name === 'Equals' ? equals.nextSibling : null
        },
    })
    return getMadeKind(made, state)
}

// The names after a dot: `console.`, `Math.`, `list.` when the code shows what list holds.
const completeMembers = (context: CompletionContext): CompletionResult | null => {
    const typed = context.matchBefore(/\.[\w$]*$/)
    if (!typed) return null
    const { state } = context
    const holder = syntaxTree(state).resolveInner(typed.from, -1)

    const name = holder.name === 'VariableName' ? state.sliceDoc(holder.from, holder.to) : null
    const kind = name === null
        // a value written out before the dot: "text".length, [1, 2].length
        ? getMadeKind(holder.name === ']' ? holder.parent : holder, state)
        : objects.has(name) || functions.has(name) ? name : getVariableKind(name, holder.from, state)
    if (!kind) return null
    const options = typeof kind === 'string' ? getMembers(kind) : kind.own.filter(isName).map(name => value(name, 'your object'))
    return options.length ? { from: typed.from + 1, options, validFor: /^[\w$]*$/ } : null
}

// Where a name that stands on its own makes no sense: inside text and comments, after a dot,
// and where the learner is making up a new name.
export const NO_NAMES = ['String', 'TemplateString', 'LineComment', 'BlockComment', 'RegExp', 'PropertyName', 'PropertyDefinition', 'VariableDefinition']

const completeGlobals = (context: CompletionContext): CompletionResult | null => {
    const typed = context.matchBefore(/[\w$]+$/)
    if (!typed && !context.explicit) return null
    const from = typed ? typed.from : context.pos
    if (context.state.sliceDoc(from - 1, from) === '.') return null
    if (NO_NAMES.includes(syntaxTree(context.state).resolveInner(context.pos, -1).name)) return null
    return { from, options: GLOBAL_NAMES, validFor: /^[\w$]*$/ }
}

// For the editor's list. The names the learner made come from the editor's own reading of the code.
export const NAME_SOURCES = [completeMembers, completeGlobals]
