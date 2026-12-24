import * as ESTree from 'estree'
import { JSValue } from '@/core/types'
import { Memory, formatHeld, listRowKeys } from '@/core/stepViews/values'
import { keyLabel } from '@/core/keys'
import { findScopeIndexOf } from '@/core/stepViews/memory'
import { listAll } from '@/core/stepViews/words'
import { say } from '@/core/stepViews/level'

// Words about an object that more than one name leads to. A variable holds a link, not the
// object: `const same = user` copies the link, so a change made through one name shows
// through the other. These sentences say so at the step where it happens.

// What an object is called in a sentence. Undefined for what is not drawn as an object with
// rows, like a function or a promise.
const kindOf = (memory: Memory, ref: number): string | undefined => {
    const object = memory.heap[ref]
    if (!object || object.type === 'function' || object.builtin || object.made || object.promise) return undefined
    if (object.type === 'array') return 'array'
    return object.kind === 'map' || object.kind === 'weakmap' ? 'map' : object.kind ? 'set' : 'object'
}

const isLinkTo = (value: JSValue | undefined, ref: number) => value?.type === 'reference' && value.ref === ref

// Every name the running code can reach an object by: the variables that hold a link to it,
// then the properties and items of the objects those variables hold, like `user.tags`.
export const findHolders = (memory: Memory, ref: number): string[] => {
    const names: string[] = []
    const paths: string[] = []
    const seen = new Set<string>()
    for (let index = memory.scopes.length - 1; index >= 0; index--) {
        for (const [name, variable] of Object.entries(memory.scopes[index].variables)) {
            // a name of an inner scope hides the same name further out
            if (seen.has(name)) continue
            seen.add(name)
            const value = variable.value as JSValue | undefined
            if (value?.type !== 'reference') continue
            if (value.ref === ref) {
                names.push(name)
                continue
            }
            const object = memory.heap[value.ref]
            if (!object || kindOf(memory, value.ref) === undefined) continue
            if (object.type === 'array') {
                object.elements.forEach((item, position) => {
                    if (isLinkTo(item, ref)) paths.push(`${name}[${position}]`)
                })
            } else if (object.type === 'object' && !object.kind) {
                for (const key of listRowKeys(object)) {
                    if (isLinkTo(object.properties[key], ref)) paths.push(`${name}.${keyLabel(key)}`)
                }
            }
        }
    }
    return [...names, ...paths]
}

// A name gets a link to an object that another name leads to already: what it holds, in
// words. Undefined when no other name leads there, as for an object that was just made.
export const describeSameLink = (value: JSValue | undefined, memory: Memory, own: string): string | undefined => {
    if (value?.type !== 'reference') return undefined
    const kind = kindOf(memory, value.ref)
    const other = findHolders(memory, value.ref).find(name => name !== own)
    return kind && other ? say(`a link to the same ${kind} as ${other}`, `a reference to the same ${kind} as ${other}`) : undefined
}

// "x now holds …", with the note that nothing is copied when the link is shared.
export const describeHeld = (name: string, value: JSValue | undefined, memory: Memory) => {
    const same = describeSameLink(value, memory, name)
    return same
        ? say(`${name} now holds ${same}. Nothing is copied.`, `${name} is assigned ${same}. No copy is made.`)
        : say(`${name} now holds ${formatHeld(value, memory.heap)}.`, `${name} is assigned ${formatHeld(value, memory.heap)}.`)
}

// An object was changed through one name: who else leads to it and sees the change. `own` is
// the code the change was made through, like `same` in same.name = "Bo". '' when no other name
// leads there, or when it cannot be told which of the names `own` is.
export const describeSharedChange = (ref: number, memory: Memory, own: ESTree.Node, src: (node: ESTree.Node) => string): string => {
    if (own.type === 'ThisExpression') return ''
    const kind = kindOf(memory, ref)
    const holders = findHolders(memory, ref)
    const path = src(own)
    if (!kind || !holders.includes(path)) return ''
    const other = holders.find(name => name !== path)
    return other ? say(` ${other} links to the same ${kind}, so it changes too.`, ` ${other} references the same ${kind}, so it sees the change too.`) : ''
}

// `{ ...book, price: 8 }`: a property written after the dots takes the place of the copied
// one. Written before the dots, the copy takes its place: most likely a slip.
const describeReplaced = (expression: ESTree.ObjectExpression, spread: ESTree.SpreadElement, from: string, ref: number, memory: Memory): string => {
    const made = memory.heap[ref]
    const name = spread.argument.type === 'Identifier' ? spread.argument.name : ''
    const held = memory.scopes[findScopeIndexOf(memory.scopes, name)]?.variables[name]?.value
    const source = held?.type === 'reference' ? memory.heap[held.ref] : undefined
    if (!made || !source || source.type !== 'object' || source.kind) return ''
    const at = expression.properties.indexOf(spread)
    const keyOf = (part: ESTree.Property | ESTree.SpreadElement) => part.type !== 'Property' || part.computed ? null
        : part.key.type === 'Identifier' ? part.key.name : part.key.type === 'Literal' ? String(part.key.value) : null
    const isCopied = (key: string | null): key is string => key !== null && Object.prototype.hasOwnProperty.call(source.properties, key)
    const before = expression.properties.slice(0, at).map(keyOf).filter(isCopied)
    const after = expression.properties.slice(at + 1).map(keyOf).filter(isCopied)
    if (before.length) {
        return say(
            ` Careful: ${before[0]} stands before the ..., so the ${before[0]} of ${from} takes its place. To keep it, write it after ...${from}.`,
            ` Careful: ${before[0]} comes before the spread, so the ${before[0]} of ${from} overwrites it. To keep it, write it after ...${from}.`,
        )
    }
    if (after.length !== 1) return after.length ? say(` Then ${listAll(after)} get their new values.`, ` Then ${listAll(after)} are overwritten.`) : ''
    const value = formatHeld(made.properties[after[0]], memory.heap)
    const shown = value.length <= MAX_VALUE ? `, ${value}` : ''
    return say(` Then ${after[0]} gets its new value${shown}.`, ` Then ${after[0]} is overwritten${shown ? ` with ${value}` : ''}.`)
}

// The longest value such a sentence writes out.
const MAX_VALUE = 30

// `{ ...user }` or `[...list]`: what the three dots copy, and what the copy still shares.
export const describeSpread = (expression: ESTree.ObjectExpression | ESTree.ArrayExpression, ref: number, memory: Memory, src: (node: ESTree.Node) => string): string => {
    const parts: (ESTree.Node | null)[] = expression.type === 'ArrayExpression' ? expression.elements : expression.properties
    const spreads = parts.filter((part): part is ESTree.SpreadElement => part?.type === 'SpreadElement')
    if (spreads.length !== 1 || spreads[0].argument.type !== 'Identifier') return ''
    const made = memory.heap[ref]
    const from = src(spreads[0].argument)
    const isArray = made?.type === 'array'
    const replaced = expression.type === 'ObjectExpression' ? describeReplaced(expression, spreads[0], from, ref, memory) : ''
    const copies = say(` The ... copies each ${isArray ? 'item' : 'property'} of ${from}.${replaced}`, ` The spread makes a shallow copy of each ${isArray ? 'element' : 'own property'} of ${from}.${replaced}`)
    // the first value that is a link: the copy and the first one share what it leads to
    const held: [string, JSValue | undefined][] = isArray
        ? made.elements.map((item, position) => [say(`Item ${position}`, `Element ${position}`), item])
        : made ? listRowKeys(made).map(key => [keyLabel(key), made.properties[key]]) : []
    const shared = held.find(([, value]) => value?.type === 'reference' && kindOf(memory, value.ref) !== undefined && findHolders(memory, value.ref).length > 0)
    const link = shared?.[1]
    if (!shared || link?.type !== 'reference') return copies
    return say(`${copies} ${shared[0]} is a link, so both share one ${kindOf(memory, link.ref)}.`, `${copies} ${shared[0]} is a reference, so both share one ${kindOf(memory, link.ref)}.`)
}
