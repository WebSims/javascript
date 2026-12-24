import * as ESTree from 'estree'
import { Heap, HeapObject, JSValue } from '@/core/types'
import { classOf, nameClassHome } from '@/core/stepViews/values'
import { FrameState, functionOf, nameOf } from '@/core/stepViews/reading'
import { listNames } from '@/core/stepViews/words'
import { say } from '@/core/stepViews/level'

// Words about classes: what a class is, what `new` does, what `this` is inside a constructor
// or a method, and which class a method comes from.

const withArticle = (name: string) => `${/^[aeiou]/i.test(name) ? 'an' : 'a'} ${name}`

// A class statement has run: what a class is for.
export const describeClass = (node: ESTree.Class, src: (node: ESTree.Node) => string) => {
    const name = node.id?.name ?? ''
    const ready = say(`The class ${name} is ready: a plan for making objects.`, `The class ${name} is defined: a constructor function with methods on its prototype.`)
    if (node.superClass) {
        const parent = src(node.superClass)
        return say(`${ready} It extends ${parent}, so ${withArticle(name)} can do what ${withArticle(parent)} can.`, `${ready} It extends ${parent}: ${parent}.prototype is next in its prototype chain.`)
    }
    const methods = node.body.body.flatMap(member =>
        member.type === 'MethodDefinition' && member.kind === 'method' && !member.static && !member.computed && member.key.type === 'Identifier' ? [member.key.name] : [])
    return methods.length > 0 ? say(`${ready} Each object can use ${listNames(methods)}.`, `${ready} Its instances share ${listNames(methods)} through the prototype.`) : ready
}

// `new Dog("Rex")` is called: a new object is made, and whose code fills it.
export const describeNew = (title: string, written: string, fn: HeapObject | undefined, caller: FrameState) => {
    const runs = fn?.type === 'function' ? fn.classNode?.id?.name : undefined
    const waits = say(`${nameOf(caller, true)} waits.`, `${nameOf(caller, true)} waits for the constructor to return.`)
    const made = say(`${title} makes a new, empty object.`, `new creates an empty object linked to the prototype, and binds it to this.`)
    if (fn?.type === 'function' && !fn.classNode) return say(`${made} The function ${written} fills it. ${waits}`, `${made} The constructor function ${written} initializes it. ${waits}`)
    if (runs && runs !== written) return say(`${made} ${written} has no constructor, so the constructor of ${runs} fills it. ${waits}`, `${made} ${written} has no constructor of its own, so the inherited constructor of ${runs} runs. ${waits}`)
    return say(`${made} The constructor of ${written} fills it. ${waits}`, `${made} The constructor of ${written} initializes it. ${waits}`)
}

// `super(...)` is called in a constructor: the class it extends does its part.
export const describeSuper = (title: string, fn: HeapObject | undefined, caller: FrameState) => {
    const runs = fn?.type === 'function' ? fn.classNode?.id?.name : undefined
    return say(`${title} runs the constructor of ${runs ?? 'the class it extends'} on the same new object. ${nameOf(caller, true)} waits.`, `${title} calls the parent constructor of ${runs ?? 'the base class'} with the same this. ${nameOf(caller, true)} waits.`)
}

// The card of a constructor closes.
export const describeNewEnd = (finished: FrameState, caller: FrameState | undefined) => {
    if (finished.made === 'super') return say(`The ${finished.title} card is finished. The class it extends has done its part of the new object.`, `${finished.title} is popped off the call stack. The parent constructor has initialized its part of this.`)
    return say(`The ${finished.title} card is finished. The new object goes back to ${nameOf(caller)}.`, `${finished.title} is popped off the call stack. new evaluates to the new instance, back in ${nameOf(caller)}.`)
}

// `this` is read in a constructor, or for the first time in a method that was called on an
// object. Undefined when there is nothing to add to "this is …".
export const describeThis = (frame: FrameState, caller: FrameState | undefined, valueText: string): string | undefined => {
    if (frame.made) return valueText === '{}' ? say('this is the new object, still empty.', 'this is bound to the new instance, still empty.') : say(`this is the new object: ${valueText}.`, `this is bound to the new instance: ${valueText}.`)
    if (!frame.calledOn || frame.saidThis) return undefined
    frame.saidThis = true
    const method = functionOf(frame.title)
    if (frame.calledOn === 'super') return say(`this is the same object as in ${nameOf(caller)}: super.${method} works on it too.`, `this stays bound to the same object as in ${nameOf(caller)}: super.${method} runs with it.`)
    if (frame.calledOn === 'this') return say(`this is the same object as in ${nameOf(caller)}: ${method} was called on it.`, `this stays bound to the same object as in ${nameOf(caller)}: ${method} was called as its method.`)
    // `rex.eat(2).learn("sit")`: the object is the answer of a call, and has no name.
    if (frame.calledOn.includes('(')) return say(`this is the object that ${frame.calledOn.length <= 24 ? frame.calledOn : 'the call before it'} gave back: ${method} was called on it.`, `this is bound to the object that ${frame.calledOn.length <= 24 ? frame.calledOn : 'the call before it'} returned: ${method} was called as its method.`)
    return say(`this is ${frame.calledOn} here: the object that ${method} was called on.`, `this is bound to ${frame.calledOn}: ${method} was called as its method.`)
}

// A method is read from an object that does not hold it: the class it comes from.
export const describeMethodHome = (fn: JSValue | undefined, holder: HeapObject | undefined, heap: Heap): string => {
    const method = fn?.type === 'reference' ? heap[fn.ref] : undefined
    const home = method?.type === 'function' && method.homeObject !== undefined ? nameClassHome(heap[method.homeObject], heap) : undefined
    if (!home) return ''
    const own = classOf(holder, heap)
    return own && own !== home ? say(` It comes from ${home}, the class that ${own} extends.`, ` It is inherited from ${home}.prototype through the prototype chain.`) : say(` It comes from the class ${home}.`, ` It is found on ${home}.prototype.`)
}
