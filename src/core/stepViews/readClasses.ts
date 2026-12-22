import * as ESTree from 'estree'
import { Heap, HeapObject, JSValue } from '@/core/types'
import { classOf, nameClassHome } from '@/core/stepViews/values'
import { FrameState, functionOf, nameOf } from '@/core/stepViews/reading'
import { listNames } from '@/core/stepViews/words'

// Words about classes: what a class is, what `new` does, what `this` is inside a constructor
// or a method, and which class a method comes from.

const withArticle = (name: string) => `${/^[aeiou]/i.test(name) ? 'an' : 'a'} ${name}`

// A class statement has run: what a class is for.
export const describeClass = (node: ESTree.Class, src: (node: ESTree.Node) => string) => {
    const name = node.id?.name ?? ''
    const ready = `The class ${name} is ready: a plan for making objects.`
    if (node.superClass) {
        const parent = src(node.superClass)
        return `${ready} It extends ${parent}, so ${withArticle(name)} can do what ${withArticle(parent)} can.`
    }
    const methods = node.body.body.flatMap(member =>
        member.type === 'MethodDefinition' && member.kind === 'method' && !member.static && !member.computed && member.key.type === 'Identifier' ? [member.key.name] : [])
    return methods.length > 0 ? `${ready} Each object can use ${listNames(methods)}.` : ready
}

// `new Dog("Rex")` is called: a new object is made, and whose code fills it.
export const describeNew = (title: string, written: string, fn: HeapObject | undefined, caller: FrameState) => {
    const runs = fn?.type === 'function' ? fn.classNode?.id?.name : undefined
    const waits = `${nameOf(caller, true)} waits.`
    const made = `${title} makes a new, empty object.`
    if (fn?.type === 'function' && !fn.classNode) return `${made} The function ${written} fills it. ${waits}`
    if (runs && runs !== written) return `${made} ${written} has no constructor, so the constructor of ${runs} fills it. ${waits}`
    return `${made} The constructor of ${written} fills it. ${waits}`
}

// `super(...)` is called in a constructor: the class it extends does its part.
export const describeSuper = (title: string, fn: HeapObject | undefined, caller: FrameState) => {
    const runs = fn?.type === 'function' ? fn.classNode?.id?.name : undefined
    return `${title} runs the constructor of ${runs ?? 'the class it extends'} on the same new object. ${nameOf(caller, true)} waits.`
}

// The card of a constructor closes.
export const describeNewEnd = (finished: FrameState, caller: FrameState | undefined) => {
    if (finished.made === 'super') return `The ${finished.title} card is finished. The class it extends has done its part of the new object.`
    return `The ${finished.title} card is finished. The new object goes back to ${nameOf(caller)}.`
}

// `this` is read in a constructor, or for the first time in a method that was called on an
// object. Undefined when there is nothing to add to "this is …".
export const describeThis = (frame: FrameState, caller: FrameState | undefined, valueText: string): string | undefined => {
    if (frame.made) return valueText === '{}' ? 'this is the new object, still empty.' : `this is the new object: ${valueText}.`
    if (!frame.calledOn || frame.saidThis) return undefined
    frame.saidThis = true
    const method = functionOf(frame.title)
    if (frame.calledOn === 'super') return `this is the same object as in ${nameOf(caller)}: super.${method} works on it too.`
    if (frame.calledOn === 'this') return `this is the same object as in ${nameOf(caller)}: ${method} was called on it.`
    // `rex.eat(2).learn("sit")`: the object is the answer of a call, and has no name.
    if (frame.calledOn.includes('(')) return `this is the object that ${frame.calledOn.length <= 24 ? frame.calledOn : 'the call before it'} gave back: ${method} was called on it.`
    return `this is ${frame.calledOn} here: the object that ${method} was called on.`
}

// A method is read from an object that does not hold it: the class it comes from.
export const describeMethodHome = (fn: JSValue | undefined, holder: HeapObject | undefined, heap: Heap): string => {
    const method = fn?.type === 'reference' ? heap[fn.ref] : undefined
    const home = method?.type === 'function' && method.homeObject !== undefined ? nameClassHome(heap[method.homeObject], heap) : undefined
    if (!home) return ''
    const own = classOf(holder, heap)
    return own && own !== home ? ` It comes from ${home}, the class that ${own} extends.` : ` It comes from the class ${home}.`
}
