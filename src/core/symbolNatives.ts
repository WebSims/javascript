import Simulator, { primitive } from '@/core/simulator'
import { BuiltinFunction, BuiltinObject, Native, NativeCall, UNDEFINED, arg, isUndefined } from '@/core/native'
import { WELL_KNOWN_SYMBOLS } from '@/core/keys'

// Symbols: values that are each one of a kind. `Symbol("id")` makes a new one every time, and
// no other value is equal to it. They are mostly used as names of properties that no text can
// clash with, like Symbol.iterator. A symbol is kept as a real JavaScript symbol, so typeof,
// === and its description work as they do in JavaScript.

function thisSymbol(this: Simulator, call: NativeCall, method: string): symbol {
    const value = call.thisValue
    if (value.type !== 'primitive' || typeof value.value !== 'symbol') {
        return this.throwError(call.node, 'TypeError', `${method} requires that 'this' be a Symbol`)
    }
    return value.value
}

export const SYMBOL_NATIVES: Record<string, Native> = {
    'Symbol': function (call) {
        const description = arg(call, 0)
        return primitive(Symbol(isUndefined(description) ? undefined : this.toString(description)))
    },
    // Symbol.for("app.id") gives the same symbol every time it is asked for that name.
    'Symbol.for': function (call) {
        const name = this.toString(arg(call, 0))
        let symbol = this.symbolRegistry.get(name)
        if (!symbol) {
            symbol = Symbol(name)
            this.symbolRegistry.set(name, symbol)
        }
        return primitive(symbol)
    },
    'Symbol.keyFor': function (call) {
        const symbol = arg(call, 0)
        if (symbol.type !== 'primitive' || typeof symbol.value !== 'symbol') {
            return this.throwError(call.node, 'TypeError', `${this.toString(symbol)} is not a symbol`)
        }
        for (const [name, known] of this.symbolRegistry) if (known === symbol.value) return primitive(name)
        return UNDEFINED
    },
    'Symbol.prototype.toString': function (call) { return primitive(thisSymbol.call(this, call, 'Symbol.prototype.toString').toString()) },
    'Symbol.prototype.valueOf': function (call) { return primitive(thisSymbol.call(this, call, 'Symbol.prototype.valueOf')) },
    'get Symbol.prototype.description': function (call) { return primitive(thisSymbol.call(this, call, 'Symbol.prototype.description').description) },
}

export const SYMBOL_BUILTINS: { objects: BuiltinObject[], functions: BuiltinFunction[] } = {
    objects: [{ name: 'Symbol.prototype', methods: ['toString', 'valueOf'], getters: ['description'] }],
    functions: [{ name: 'Symbol', methods: ['for', 'keyFor'], values: WELL_KNOWN_SYMBOLS, prototype: 'Symbol.prototype' }],
}
