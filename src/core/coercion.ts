import * as ESTree from "estree"
import Simulator from "@/core/simulator"
import { formatRegExp } from "@/core/regexp"
import { HAS_INSTANCE_KEY, TO_PRIMITIVE_KEY } from "@/core/keys"
import { JSValue, HEAP_OBJECT_TYPE, FunctionObject, PrimitiveValue, CoerceHandlerMap, JSValuePrimitive, JSValueReference, JS_VALUE_UNDEFINED } from "@/core/types"

/**
 * JavaScript Type Coercion Utilities
 * Implements ECMAScript Abstract Operations for type conversion
 */

/**
 * Simplified coercion using built-in JavaScript methods
 */

export const coerceHandlers = {} as CoerceHandlerMap

coerceHandlers['toBoolean'] = function (jsValue: JSValue): boolean {
    // Objects are always truthy
    if (jsValue.type !== "primitive") return true

    return Boolean(jsValue.value)
}

coerceHandlers['toString'] = function (jsValue: JSValue): string {
    if (jsValue.type === "primitive" && typeof jsValue.value === "string")
        return jsValue.value

    let stringResult: string
    if (jsValue.type === "primitive") {
        stringResult = String(jsValue.value)
    } else {
        const primitiveValue = this.toPrimitive(jsValue, 'string')
        if (typeof primitiveValue === 'symbol') return this.throwConversionError('Cannot convert a Symbol value to a string')
        stringResult = String(primitiveValue)
    }

    return stringResult
}

coerceHandlers['toNumber'] = function (jsValue: JSValue): number {
    if (jsValue.type === "primitive" && typeof jsValue.value === "number")
        return jsValue.value

    let numberResult: number
    if (jsValue.type === "primitive") {
        numberResult = Number(jsValue.value)
    } else {
        const primitiveValue = this.toPrimitive(jsValue, 'number')
        numberResult = Number(primitiveValue)
    }

    return numberResult
}

coerceHandlers['toInt32'] = function (jsValue: JSValue): number {
    const num = this.toNumber(jsValue)
    return num | 0 // Convert to 32-bit signed integer
}

coerceHandlers['toUint32'] = function (jsValue: JSValue): number {
    const num = this.toNumber(jsValue)
    return num >>> 0 // Convert to 32-bit unsigned integer
}

// An object as a plain value, the way JavaScript asks for it. With a `hint` of 'string' it asks
// the object's toString() first, otherwise its valueOf() first (a date reads as text unless a
// number is asked for). A method the program wrote is called, with steps of its own. An object
// with [Symbol.toPrimitive] is asked that way only.
coerceHandlers['toPrimitive'] = function (jsValue: JSValue, hint?: 'number' | 'string'): PrimitiveValue {
    if (jsValue.type === "primitive") {
        return jsValue.value
    }
    const exotic = this.readProperty(jsValue, TO_PRIMITIVE_KEY)
    if (exotic.type === 'reference' || (exotic.value !== undefined && exotic.value !== null)) {
        if (!this.isCallable(exotic)) return this.throwConversionError(`${this.toString(exotic)} is not a function`)
        const answer = this.callConversion('[Symbol.toPrimitive]', exotic, jsValue, [{ type: 'primitive', value: hint ?? 'default' }])
        if (answer.type === 'primitive') return answer.value
        return this.throwConversionError('Cannot convert object to primitive value')
    }
    const textFirst = hint === 'string' || (hint === undefined && this.getHeapObject(jsValue.ref).date !== undefined)
    for (const name of textFirst ? ['toString', 'valueOf'] : ['valueOf', 'toString']) {
        const method = this.readProperty(jsValue, name)
        if (!this.isCallable(method)) continue
        const native = (this.getHeapObject(method.ref) as FunctionObject).native
        // A wrapper object like new Number(5) answers with the plain value inside it.
        const { wraps } = this.getHeapObject(jsValue.ref)
        if (native && wraps !== undefined) {
            if (name === 'valueOf' || typeof wraps === 'symbol') return wraps
            return String(wraps)
        }
        // JavaScript's own valueOf gives the object itself back, which is no plain value.
        if (native === 'Object.prototype.valueOf') continue
        if (native?.endsWith('.prototype.toString')) return objectToText(this, jsValue.ref, [])
        const answer = this.callConversion(name, method, jsValue, [])
        if (answer.type === 'primitive') return answer.value
    }
    return this.throwConversionError('Cannot convert object to primitive value')
}

// An object as text, the way JavaScript's own toString() writes it. `seen` stops an array that holds itself.
const objectToText = (simulator: Simulator, ref: number, seen: number[]): string => {
    const heapObj = simulator.getHeapObject(ref)
    if (heapObj.type === HEAP_OBJECT_TYPE.ARRAY) {
        if (seen.includes(ref)) return ''
        // [1, [2, 3], null] becomes "1,2,3," : null and undefined are left empty.
        return heapObj.elements.map(element => {
            if (element.type === 'reference') {
                const inner = simulator.getHeapObject(element.ref)
                const ownText = simulator.readProperty(element, 'toString')
                const isPlainArray = inner.type === HEAP_OBJECT_TYPE.ARRAY && ownText.type === 'reference'
                    && (simulator.getHeapObject(ownText.ref) as FunctionObject).native === 'Array.prototype.toString'
                return isPlainArray ? objectToText(simulator, element.ref, [...seen, ref]) : simulator.toString(element)
            }
            return element.value === null || element.value === undefined ? '' : String(element.value)
        }).join(',')
    }
    if (heapObj.type === HEAP_OBJECT_TYPE.FUNCTION) {
        if (heapObj.classNode) return `class ${heapObj.classNode.id?.name ?? ''} { [code] }`
        if (heapObj.native) return `function ${heapObj.native.split('.').pop()}() { [native code] }`
        return `function ${simulator.getFunctionName(heapObj)}() { [code] }`
    }
    if (heapObj.regex) return formatRegExp(heapObj.regex)
    if (heapObj.date !== undefined) return new Date(heapObj.date).toString()
    // An error reads as "TypeError: message".
    if (simulator.isError({ type: 'reference', ref })) return simulator.describeThrown({ type: 'reference', ref })
    return simulator.describeReceiver({ type: 'reference', ref })
}

// Every value that is not an object is a real JavaScript value here, so once both sides are
// primitives, JavaScript's own operators give the exact answer, with all of their quirks.
type Operand = string & number

coerceHandlers['binaryOperator'] = function (
    operator: ESTree.BinaryOperator,
    left: JSValue,
    right: JSValue,
): JSValuePrimitive {
    const result = (value: PrimitiveValue): JSValuePrimitive => ({ type: 'primitive', value })

    switch (operator) {
        case "===":
        case "!==": {
            const same = left.type === "reference" || right.type === "reference"
                ? left.type === right.type && (left as JSValueReference).ref === (right as JSValueReference).ref
                : left.value === right.value
            return result(operator === "===" ? same : !same)
        }
        case "==":
        case "!=": {
            let same: boolean
            if (left.type === "reference" && right.type === "reference") {
                same = left.ref === right.ref
            } else if (left.type === "reference" || right.type === "reference") {
                const primitive = left.type === "primitive" ? left.value : right.type === "primitive" ? right.value : undefined
                // null and undefined are only equal to each other, never to an object.
                same = primitive !== null && primitive !== undefined && this.toPrimitive(left) == this.toPrimitive(right)
            } else {
                same = left.value == right.value
            }
            return result(operator === "==" ? same : !same)
        }
        case "in": {
            if (right.type !== "reference") {
                throw new Error(`Cannot use 'in' operator to search for '${this.toString(left)}' in ${this.toString(right)}`)
            }
            // Own properties and the ones from its prototypes, like "push" in [].
            const key = this.toPropertyKey(left)
            let current: JSValue | null = right
            while (current) {
                if (this.hasOwnKey(current, key)) return result(true)
                const proto = this.getPrototypeRef(current)
                current = proto === null ? null : { type: 'reference', ref: proto }
            }
            return result(false)
        }
        case "instanceof": {
            if (right.type !== "reference") throw new Error("Right-hand side of 'instanceof' is not an object")
            // A class or object with its own [Symbol.hasInstance]() says itself what it counts as its own.
            const asks = this.readProperty(right, HAS_INSTANCE_KEY)
            if (asks.type === 'reference' && this.isCallable(asks)) {
                return result(this.toBoolean(this.callConversion('[Symbol.hasInstance]', asks, right, [left])))
            }
            if (!this.isCallable(right)) throw new Error("Right-hand side of 'instanceof' is not callable")
            const prototype = this.readProperty(right, 'prototype')
            return result(prototype.type === 'reference' && this.isInstanceOf(left, prototype.ref))
        }
    }

    const hint = operator === '+' ? undefined : 'number'
    const a = this.toPrimitive(left, hint) as Operand
    const b = this.toPrimitive(right, hint) as Operand
    switch (operator) {
        case "+": return result(a + b)
        case "-": return result(a - b)
        case "*": return result(a * b)
        case "/": return result(a / b)
        case "%": return result(a % b)
        case "**": return result(a ** b)
        case "<": return result(a < b)
        case "<=": return result(a <= b)
        case ">": return result(a > b)
        case ">=": return result(a >= b)
        case "<<": return result(a << b)
        case ">>": return result(a >> b)
        case ">>>": return result(a >>> b)
        case "|": return result(a | b)
        case "^": return result(a ^ b)
        case "&": return result(a & b)
        default:
            throw new Error(`Unsupported binary operator: ${operator}`)
    }
}
// Whether `left || right`, `left && right` or `left ?? right` works out its right side at all.
coerceHandlers['needsRightSide'] = function (operator: ESTree.LogicalOperator, left: JSValue): boolean {
    switch (operator) {
        case "||": return !this.toBoolean(left)
        case "&&": return this.toBoolean(left)
        case "??": return left.type === "primitive" && (left.value === null || left.value === undefined)
    }
}

coerceHandlers['updateOperator'] = function (
    operator: ESTree.UpdateOperator,
    operand: JSValue,
    isPrefix: boolean
): { newValue: JSValue, returnValue: JSValue } {
    // 5n++ stays a bigint.
    if (operand.type === 'primitive' && typeof operand.value === 'bigint') {
        const newValue = { type: "primitive", value: operator === '++' ? operand.value + 1n : operand.value - 1n } as const
        return { newValue, returnValue: isPrefix ? newValue : operand }
    }
    const operandNum = this.toNumber(operand)

    switch (operator) {
        case "++": {
            const newValue = { type: "primitive", value: operandNum + 1 } as const
            const returnValue = isPrefix ? newValue : { type: "primitive", value: operandNum } as const
            return { newValue, returnValue }
        }
        case "--": {
            const newValue = { type: "primitive", value: operandNum - 1 } as const
            const returnValue = isPrefix ? newValue : { type: "primitive", value: operandNum } as const
            return { newValue, returnValue }
        }
        default:
            throw new Error(`Unsupported update operator: ${operator}`)
    }
}

coerceHandlers['unaryOperator'] = function (
    operator: ESTree.UnaryOperator,
    operand: JSValue,
): JSValuePrimitive {
    switch (operator) {
        case '+': {
            const operandNum = this.toNumber(operand)
            return { type: 'primitive', value: +operandNum }
        }
        case '-': {
            if (operand.type === 'primitive' && typeof operand.value === 'bigint') return { type: 'primitive', value: -operand.value }
            const operandNum = this.toNumber(operand)
            return { type: 'primitive', value: -operandNum }
        }
        case '!': {
            const operandBool = this.toBoolean(operand)
            return { type: 'primitive', value: !operandBool }
        }
        case '~': {
            const operandInt32 = this.toInt32(operand)
            return { type: 'primitive', value: ~operandInt32 }
        }
        case 'void': {
            return JS_VALUE_UNDEFINED
        }
        case 'typeof': {
            if (operand.type === 'reference') {
                const heapObj = this.getHeapObject(operand.ref)
                if (heapObj.type === HEAP_OBJECT_TYPE.FUNCTION) {
                    return { type: 'primitive', value: HEAP_OBJECT_TYPE.FUNCTION }
                }
                return { type: 'primitive', value: HEAP_OBJECT_TYPE.OBJECT }
            } else {
                return { type: 'primitive', value: typeof operand.value }
            }
        }
        case 'delete': {
            return { type: 'primitive', value: true }
        }
        default:
            throw new Error(`Unsupported unary operator: ${operator}`)
    }
}