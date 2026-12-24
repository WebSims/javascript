import * as ESTree from 'estree'
import { Heap, JSValue, isHole } from '@/core/types'
import { MAX_QUOTE } from '@/core/stepViews/code'
import { say } from '@/core/stepViews/level'

// `const { name, age } = user` and `const [first, second] = prices` take values out of an
// object or an array. The sentences say where each value comes from, in the words the learner
// already knows: user.name, prices[0].

// One step into a value: an item of an array, or a property of an object.
type Hop = { index: number } | { key: string }

// Where a pattern takes the value of one of its names from.
export type PatternPlace = {
    hops: Hop[]
    // the name after `...`: it gets what is left of this kind of thing, at the end of `hops`
    rest?: 'array' | 'object'
    // the pattern gives the name a value to use when it finds none: `{ zip = "none" }`
    hasDefault: boolean
}

// null when the pattern does not make the name, or takes it from a key that is worked out.
export const findPlace = (pattern: ESTree.Node | null, name: string): PatternPlace | null => {
    if (!pattern) return null
    if (pattern.type === 'Identifier') return pattern.name === name ? { hops: [], hasDefault: false } : null
    if (pattern.type === 'AssignmentPattern') {
        const place = findPlace(pattern.left, name)
        return place && (place.hops.length === 0 && !place.rest ? { ...place, hasDefault: true } : place)
    }
    const inside = (hop: Hop, part: ESTree.Node | null): PatternPlace | null => {
        if (part?.type === 'RestElement') {
            const place = findPlace(part.argument, name)
            if (!place) return null
            return place.hops.length === 0 && !place.rest ? { hops: [], rest: pattern.type === 'ArrayPattern' ? 'array' : 'object', hasDefault: false } : null
        }
        const place = findPlace(part, name)
        return place && { ...place, hops: [hop, ...place.hops] }
    }
    if (pattern.type === 'ArrayPattern') {
        for (const [index, element] of pattern.elements.entries()) {
            const place = inside({ index }, element)
            if (place) return place
        }
    }
    if (pattern.type === 'ObjectPattern') {
        for (const property of pattern.properties) {
            if (property.type === 'RestElement') {
                const place = inside({ key: '' }, property)
                if (place) return place
                continue
            }
            const key = !property.computed && property.key.type === 'Identifier' ? property.key.name
                : property.key.type === 'Literal' ? String(property.key.value) : null
            const place = key === null ? null : inside({ key }, property.value)
            if (place) return place
        }
    }
    return null
}

// The hops as code writes them after a name: `.name`, `[0]`, `["my key"]`.
const writeHops = (hops: Hop[]) => hops.map(hop => 'index' in hop ? `[${hop.index}]` : /^[A-Za-z_$][\w$]*$/.test(hop.key) ? `.${hop.key}` : `[${JSON.stringify(hop.key)}]`).join('')

// The object or array a place is in, and the key of its row there. `found` is the value at the
// place, undefined when nothing is there. null when the way does not lead through objects.
export const followPlace = (place: PatternPlace, from: JSValue | undefined, heap: Heap): { ref: number, key: string, found: JSValue | undefined } | null => {
    if (place.hops.length === 0 || place.rest) return null
    let value = from
    for (const [position, hop] of place.hops.entries()) {
        const holder = value?.type === 'reference' ? heap[value.ref] : undefined
        if (value?.type !== 'reference' || !holder || holder.type === 'function') return null
        const key = 'index' in hop ? String(hop.index) : hop.key
        const held = holder.type === 'array' && 'index' in hop ? holder.elements[hop.index] as JSValue | undefined : holder.properties[key] as JSValue | undefined
        const found = held && isHole(held) ? undefined : held
        if (position === place.hops.length - 1) return { ref: value.ref, key, found }
        value = found
    }
    return null
}

// The sentence of the step that gives a name of a pattern its value. `held` is the value as a
// sentence says it, `source` the code the pattern takes from (null when that is long or has
// no name), `isMissing` that nothing was found at the place, `holder` what the place is in.
export const describeTaken = (name: string, held: string, place: PatternPlace, source: string | null, isMissing: boolean, holder?: 'array' | 'object'): string => {
    if (place.rest === 'array') return say(`${name} now holds ${held}: a new array with the items that are left.`, `${name} is assigned ${held}: the rest element collects the remaining elements in a new array.`)
    if (place.rest === 'object') return say(`${name} now holds ${held}: a new object with the properties that are left.`, `${name} is assigned ${held}: the rest property collects the remaining own properties in a new object.`)
    const path = source !== null && source.length + writeHops(place.hops).length <= MAX_QUOTE / 2 ? `${source}${writeHops(place.hops)}` : null
    if (place.hasDefault && isMissing) {
        const why = path ? `: ${path} is undefined` : ''
        return say(`${name} now holds ${held}, the value after the =${why}.`, `${name} is assigned ${held}, its default value${why}.`)
    }
    if (path) return say(`${name} now holds ${held}, from ${path}.`, `${name} is assigned ${held}, destructured from ${path}.`)
    // Without a name for the source: "from place 0 of the array", "from the age property of the object".
    const [hop] = place.hops
    if (!holder || isMissing || place.hops.length !== 1) return say(`${name} now holds ${held}.`, `${name} is assigned ${held}.`)
    return 'index' in hop
        ? say(`${name} now holds ${held}, from place ${hop.index} of the array.`, `${name} is assigned ${held}, from index ${hop.index} of the array.`)
        : say(`${name} now holds ${held}, from the ${hop.key} property of the ${holder}.`, `${name} is assigned ${held}, from the ${hop.key} property of the ${holder}.`)
}
