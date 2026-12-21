import { describe, expect, it } from 'vitest'
import { StepView, createStepViews } from '@/core/stepViews'
import { expectSameAsNode, runEngine } from '@/core/tests/run'

// An object where JavaScript needs a plain value: it asks the object's own toString(),
// valueOf() or [Symbol.toPrimitive](). Each test runs the same code in Node and compares.

const MONEY = 'class Money { constructor(n) { this.n = n } valueOf() { return this.n } toString() { return "$" + this.n } }\nconst a = new Money(5), b = new Money(7)\n'

describe('an object as text', () => {
    it.each([
        ['toString() in a template text, in String() and with +', 'const o = { toString() { return "hi" } }\nconsole.log(o + "!", `${o}`, String(o), "" + o)'],
        ['a class with toString()', `${MONEY}console.log(\`\${a} and \${b}\`, String(a), [a, b].join(" + "), [a, b] + "")`],
        ['toString() from a function\'s prototype', 'function F() {}\nF.prototype.toString = function () { return "F!" }\nconsole.log(new F() + "", `${new F()}`, String(new F()))'],
        ['toString() as a getter', 'const o = { get toString() { return () => "g" } }\nconsole.log(`${o}`)'],
        ['an error class with its own toString()', 'class MyErr extends Error { toString() { return "mine" } }\nconst e = new TypeError("bad")\nconsole.log(`${e}`, e + "", `${new MyErr("x")}`)'],
        ['as a property name', 'const o = { toString() { return "key" } }\nconst t = { key: 1 }\nconsole.log(t[o], o in t)\nt[o] = 2\nconsole.log(t.key, { [o]: 3 }.key)\nconst { [o]: v } = { key: 9 }\nconsole.log(v)'],
        ['as an argument of a built-in', 'const a = { toString() { return "b" } }\nconsole.log("abc".includes(a), "abc".indexOf(a), "x".concat(a), parseInt({ toString() { return "12" } }), "abc".replace(a, "X"), [1, 2].join({ toString() { return "-" } }))'],
        ['in sort() without a compare function', 'const list = [{ toString() { return "b" } }, { toString() { return "a" } }]\nconsole.log(list.sort().map(String))'],
        ['arrays inside arrays, and objects inside them', 'console.log([1, [2, [3, { toString() { return "x" } }]]] + "", String([null, undefined, 1]), [[]] + "", [{}] + "")'],
        ['JavaScript\'s own texts stay as they were', 'console.log(String({}), {} + "", [] + [], [] + {}, 1 + [2], [5] * 2, `${[1, 2]}`, `${new Map()} ${new Set()}`, /a/g + "")'],
    ])('%s', (_, code) => expectSameAsNode(code))
})

describe('an object as a number', () => {
    it.each([
        ['valueOf() in arithmetic and comparisons', 'const o = { valueOf() { return 42 } }\nconsole.log(o + 1, o * 2, o > 41, +o, -o, ~o, o % 5, 2 ** o > 1, o | 0)'],
        ['valueOf() does not change the text', 'const o = { valueOf() { return 42 } }\nconsole.log(`${o}`, String(o))'],
        ['valueOf() wins with +, toString() wins in a template text', 'const o = { valueOf() { return 42 }, toString() { return "text" } }\nconsole.log(o + 1, `${o}`, o + "", String(o), [o] + "")'],
        ['two objects added and compared', `${MONEY}console.log(a + b, a < b, a > b, b - a, Math.max(a, b))`],
        ['the left side is asked first', 'const log = []\nconst a = { valueOf() { log.push("a"); return 1 } }, b = { valueOf() { log.push("b"); return 2 } }\nconsole.log(a + b, a < b, b - a, log.join(""))'],
        ['== asks the object, === does not', 'const o = { valueOf() { return 3 } }\nconsole.log(o == 3, 3 == o, o != 3, o == null, null == o, o == undefined, o == o, o === 3)'],
        ['switch compares with ===', 'const o = { valueOf() { return 1 } }\nswitch (o) { case 1: console.log("one"); break; default: console.log("other") }'],
        ['++ and += on a variable and on a property', 'let c = { valueOf() { return 5 } }\nc++\nlet d = { valueOf() { return 5 } }\nd += 1\nlet e = { toString() { return "x" } }\ne += "y"\nconst o = { n: { valueOf() { return 1 } } }\no.n++\no.n += 2\nconsole.log(c, d, e, o.n)'],
        ['as an argument of a built-in', 'const o = { valueOf() { return 2 } }\nconsole.log(Math.pow(o, 3), [1, 2, 3].slice(o), "abcdef".slice(o), "ab".repeat(o), (10).toFixed(o), Number({ valueOf() { return "7" } }), isNaN({}))'],
        ['a bigint from valueOf()', 'const big = { valueOf() { return 10n } }\nconsole.log(big + 1n, big * 2n)\ntry { big + 1 } catch (e) { console.log(e.name, e.message) }'],
        ['a date is a number only where a number is asked for', 'const d = new Date(0)\nconsole.log(d - 1, typeof (d + 1), d * 1, d == d.toString(), d > 5, `${d}` === d.toString())'],
    ])('%s', (_, code) => expectSameAsNode(code))
})

describe('[Symbol.toPrimitive]', () => {
    it.each([
        ['gets the hint', 'const o = { [Symbol.toPrimitive](hint) { return hint === "number" ? 1 : hint === "string" ? "s" : "d" } }\nconsole.log(+o, `${o}`, o + "", o * 2, o == "d", String(o), Number(o))'],
        ['in a class', 'class Temp { constructor(c) { this.c = c } [Symbol.toPrimitive](hint) { return hint === "string" ? `${this.c}°C` : this.c } }\nconst t = new Temp(20)\nconsole.log(`${t}`, t + 5, t > 10, String(t), [t] + "", JSON.stringify({ t }))'],
        ['must give a plain value', 'const o = { [Symbol.toPrimitive]() { return {} } }\ntry { +o } catch (e) { console.log(e.name, e.message) }'],
    ])('%s', (_, code) => expectSameAsNode(code))
})

describe('an object that cannot become a plain value', () => {
    it.each([
        ['toString() gives an object, so valueOf() is asked', 'const o = { toString() { return {} }, valueOf() { return 7 } }\nconsole.log(`${o}`, o + 1)'],
        ['toString is not a function, so valueOf() is asked', 'const o = { toString: 5, valueOf() { return "v" } }\nconsole.log(`${o}`)'],
        ['both give objects', 'const o = { toString() { return {} }, valueOf() { return {} } }\ntry { o + 1 } catch (e) { console.log(e.name, e.message) }'],
        ['an object without a prototype', 'const o = Object.create(null)\ntry { `${o}` } catch (e) { console.log(e.name, e.message) }\ntry { o + 1 } catch (e) { console.log(e.name, e.message) }'],
        ['toString() gives a symbol', 'const o = { toString() { return Symbol("s") } }\ntry { `${o}` } catch (e) { console.log(e.name, e.message) }\ntry { o + "" } catch (e) { console.log(e.name, e.message) }'],
        ['an error thrown in toString() can be caught', 'const o = { toString() { throw new Error("no") } }\ntry { o + "" } catch (e) { console.log(e.message) }\ntry { String(o) } catch (e) { console.log(e.message) }\ntry { [o].join() } catch (e) { console.log(e.message) }'],
        ['an error thrown in valueOf() ends the program', 'const o = { valueOf() { throw new RangeError("no number") } }\nconsole.log("before")\no * 2\nconsole.log("after")'],
    ])('%s', (_, code) => expectSameAsNode(code))
})

describe('the steps and views of a conversion', () => {
    const read = (code: string) => {
        const steps = runEngine(code)
        const run = createStepViews(steps, code)
        const views = steps.map((_, index) => run.at(index) as StepView)
        return { steps, sentences: views.map(view => view.sentence) }
    }

    it('calls the method at the operand, by JavaScript itself', () => {
        const code = `${MONEY}const sum = a + b\n`
        const { steps } = read(code)
        const calls = steps.filter(step => step.calledAs === 'valueOf')
        expect(calls.map(step => step.calledBy)).toEqual(['JavaScript', 'JavaScript'])
        expect(calls.map(step => code.slice(...(step.node as unknown as { range: [number, number] }).range))).toEqual(['a', 'b'])
    })

    it('says why the method runs and where its answer goes', () => {
        const { sentences } = read(`${MONEY}const text = \`\${a}\`\nconst sum = a + 1\n`)
        expect(sentences).toContain('JavaScript needs this object as text: it calls toString(). The main program waits for the answer.')
        expect(sentences).toContain('The toString() card is finished. JavaScript uses its answer, "$5", in place of the object.')
        expect(sentences).toContain('JavaScript needs this object as a plain value: it calls valueOf(). The main program waits for the answer.')
        expect(sentences).toContain('The valueOf() card is finished. JavaScript uses its answer, 5, in place of the object.')
        expect(sentences).toContain('5 + 1 is 6.')
    })

    it('names the built-in that asks', () => {
        const { sentences } = read(`${MONEY}const text = [a, b].join(" and ")\n`)
        expect(sentences).toContain('join needs this object as text: it calls toString(). The main program waits for the answer.')
        expect(sentences).toContain('The toString() card is finished. Its answer, "$7", goes back to join.')
    })

    it('adds no step when JavaScript\'s own toString() answers', () => {
        const { steps } = read('const text = `${{}} ${[1, 2]}` + {}\n')
        expect(steps.some(step => step.type === 'function_call')).toBe(false)
    })
})
