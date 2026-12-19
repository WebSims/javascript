import * as ESTree from "estree"
import Simulator from "@/core/simulator"
import { formatRegExp } from "@/core/regexp"
import { JSValue, HEAP_OBJECT_TYPE, PrimitiveValue, CoerceHandlerMap, JSValuePrimitive, JSValueReference, JS_VALUE_UNDEFINED } from "@/core/types"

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
        const primitiveValue = this.toPrimitive(jsValue)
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

/**
 * Abstract operation: ToPrimitive
 * Converts an object to a primitive value
 */
coerceHandlers['toPrimitive'] = function (jsValue: JSValue, hint?: 'number'): PrimitiveValue {
    if (jsValue.type === "primitive") {
        return jsValue.value
    }
    // A date is a number where numbers are worked with (a - b, a < b), and a text elsewhere.
    const date = this.getHeapObject(jsValue.ref).date
    if (hint === 'number' && date !== undefined) return date
    return objectToText(this, jsValue.ref, [])
}

// An object as text, the way String(value) writes it. `seen` stops an array that holds itself.
const objectToText = (simulator: Simulator, ref: number, seen: number[]): string => {
    const heapObj = simulator.getHeapObject(ref)
    if (heapObj.type === HEAP_OBJECT_TYPE.ARRAY) {
        if (seen.includes(ref)) return ''
        // [1, [2, 3], null] becomes "1,2,3," : null and undefined are left empty.
        return heapObj.elements.map(element => {
            if (element.type === 'reference') return objectToText(simulator, element.ref, [...seen, ref])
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
    return "[object Object]"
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
            const key = this.toString(left)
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
coerceHandlers['logicalOperator'] = function (
    operator: ESTree.LogicalOperator,
    left: JSValue,
    getRightValue: () => JSValue,
): JSValue {
    switch (operator) {
        case "||": {
            const leftBool = this.toBoolean(left)
            if (leftBool) {
                return left
            } else {
                return getRightValue()
            }
        }
        case "&&": {
            const leftBool = this.toBoolean(left)
            if (leftBool) {
                return getRightValue()
            } else {
                return left
            }
        }
        case "??": {
            if (left.type === "primitive" && (left.value === null || left.value === undefined)) {
                return getRightValue()
            } else {
                return left
            }
        }
    }
}

coerceHandlers['assignmentOperator'] = function (
    operator: ESTree.AssignmentOperator,
    left: JSValue,
    getRightValue: () => JSValue,
): JSValue {
    // Remove the '=' from compound assignment operators
    const binaryOp = operator.slice(0, -1) as ESTree.BinaryOperator

    switch (operator) {
        case "=":
            return getRightValue() // No coercion for simple assignment
        case "||=": {
            return this.logicalOperatorHandler("||", left, getRightValue)
        }
        case "&&=": {
            return this.logicalOperatorHandler("&&", left, getRightValue)
        }
        case "??=": {
            return this.logicalOperatorHandler("??", left, getRightValue)
        }
        default: {
            const rightValue = getRightValue()
            return this.binaryOperatorHandler(binaryOp, left, rightValue)
        }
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