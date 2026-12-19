import { describe, expect, it } from 'vitest'
import { expectSameAsNode, runEngine } from '@/core/tests/run'

// Dates: new Date(…), what a date knows, how it changes and how it is written.
// Each test runs the same code in Node and compares. Both use this computer's time zone.

describe('making a date', () => {
    it.each([
        ['from its parts', 'const d = new Date(2024, 0, 15)\nconst e = new Date(2024, 11, 31, 23, 59, 58, 7)\nconst f = new Date(2024, 1)\nconst g = new Date(99, 0, 1)', ['d', 'e', 'f', 'g']],
        ['parts that run over move on', 'const d = new Date(2024, 0, 32)\nconst e = new Date(2023, 12, 1)\nconst f = new Date(2024, 1, 30)\nlet a = d.getMonth(), b = e.getFullYear(), c = f.getDate()', ['d', 'e', 'f', 'a', 'b', 'c']],
        ['from a number of milliseconds', 'const d = new Date(0)\nconst e = new Date(86400000)\nconst f = new Date(-1)\nconst g = new Date("5")\nconst h = new Date(true)\nconst i = new Date(null)', ['d', 'e', 'f', 'g', 'h', 'i']],
        ['from a text', 'const d = new Date("2024-03-10")\nconst e = new Date("2024-03-10T12:30:00Z")\nconst f = new Date("2024-03-10T12:30:00")\nconst g = new Date("March 7, 2021 10:00")', ['d', 'e', 'f', 'g']],
        ['from another date', 'const d = new Date(2024, 5, 1)\nconst copy = new Date(d)\ncopy.setFullYear(2030)\nlet same = d === copy, a = d.getFullYear(), b = copy.getFullYear()', ['d', 'copy', 'same', 'a', 'b']],
        ['a date that is not valid', 'const d = new Date("nonsense")\nconst e = new Date(undefined)\nconst f = new Date(NaN)\nlet a = d.getTime(), b = isNaN(d), c = String(d), g = d.getFullYear(), h = d.toJSON()', ['d', 'e', 'f', 'a', 'b', 'c', 'g', 'h']],
        ['a date is an object', 'const d = new Date(0)\nlet a = typeof d, b = d instanceof Date, c = d instanceof Object, e = d.constructor === Date, f = Object.keys(d)', ['a', 'b', 'c', 'e', 'f']],
        ['Date.UTC and Date.parse', 'let a = Date.UTC(2024, 0, 1), b = Date.UTC(2024, 1, 29, 12), c = Date.parse("2024-01-01"), d = Date.parse("2024-01-01T00:00:00Z"), e = Date.parse("x")', ['a', 'b', 'c', 'd', 'e']],
    ])('%s', (_, code, names) => expectSameAsNode(code, names))

    it('now', () => {
        const before = Date.now()
        const steps = runEngine('const now = new Date()\nconst ms = Date.now()\nconst text = Date()\nlet kind = typeof text')
        const { scopes, heap } = steps[steps.length - 1].memorySnapshot
        const read = (name: string) => scopes[0].variables[name].value
        const now = read('now')
        const date = now.type === 'reference' ? heap[now.ref].date : undefined
        expect(date).toBeGreaterThanOrEqual(before)
        expect(date).toBeLessThanOrEqual(Date.now())
        expect(read('ms')).toEqual({ type: 'primitive', value: expect.any(Number) })
        expect(read('kind')).toEqual({ type: 'primitive', value: 'string' })
    })
})

describe('reading a date', () => {
    it.each([
        ['its parts', 'const d = new Date(2024, 2, 10, 14, 5, 9, 250)\nlet a = d.getFullYear(), b = d.getMonth(), c = d.getDate(), e = d.getDay(), f = d.getHours(), g = d.getMinutes(), h = d.getSeconds(), i = d.getMilliseconds()', ['a', 'b', 'c', 'e', 'f', 'g', 'h', 'i']],
        ['its parts in UTC', 'const d = new Date("2024-03-10T23:30:15.500Z")\nlet a = d.getUTCFullYear(), b = d.getUTCMonth(), c = d.getUTCDate(), e = d.getUTCDay(), f = d.getUTCHours(), g = d.getUTCMinutes(), h = d.getUTCSeconds(), i = d.getUTCMilliseconds(), j = d.getTimezoneOffset()', ['a', 'b', 'c', 'e', 'f', 'g', 'h', 'i', 'j']],
        ['its moment', 'const d = new Date(1500)\nlet a = d.getTime(), b = d.valueOf(), c = +d, e = Number(d)', ['a', 'b', 'c', 'e']],
        ['the name of the day', 'const days = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]\nlet day = days[new Date(2024, 0, 15).getDay()]', ['day']],
        ['a method on something else', 'const get = new Date(0).getTime\nget()', []],
    ])('%s', (_, code, names) => expectSameAsNode(code, names))
})

describe('changing a date', () => {
    it.each([
        ['set its parts', 'const d = new Date(2024, 0, 31, 10)\nd.setFullYear(2025)\nd.setMonth(5)\nd.setDate(15)\nd.setHours(8)\nd.setMinutes(30)\nd.setSeconds(45)\nd.setMilliseconds(500)', ['d']],
        ['a set gives back the new moment', 'const d = new Date(0)\nlet a = d.setTime(5000), b = d.getTime(), c = d.setDate(d.getDate()) === d.getTime()', ['a', 'b', 'c']],
        ['tomorrow, and next month', 'const d = new Date(2024, 0, 31)\nd.setDate(d.getDate() + 1)\nlet a = d.getMonth(), b = d.getDate()\nconst e = new Date(2024, 0, 31)\ne.setMonth(e.getMonth() + 1)\nlet c = e.getMonth(), f = e.getDate()', ['d', 'e', 'a', 'b', 'c', 'f']],
        ['set with more parts at once', 'const d = new Date(2024, 0, 1)\nd.setHours(1, 2, 3, 4)\nd.setFullYear(2020, 1, 29)\nconst u = new Date(0)\nu.setUTCHours(12)\nu.setUTCFullYear(2001)\nu.setUTCMonth(1)\nu.setUTCDate(3)\nu.setUTCMinutes(4)\nu.setUTCSeconds(5)\nu.setUTCMilliseconds(6)', ['d', 'u']],
        ['a set that makes it not valid', 'const d = new Date(0)\nd.setTime(NaN)\nlet a = isNaN(d.getTime()), b = d.setDate(1)', ['d', 'a', 'b']],
        ['two names for one date', 'const d = new Date(2024, 0, 1)\nconst same = d\nsame.setFullYear(2000)\nlet a = d.getFullYear()', ['a', 'd']],
        ['a date in an object and a function', 'const trip = { start: new Date(2024, 6, 1) }\nfunction addDays(date, days) {\n  const next = new Date(date)\n  next.setDate(next.getDate() + days)\n  return next\n}\ntrip.end = addDays(trip.start, 10)', ['trip']],
        ['its own properties', 'const d = new Date(0)\nd.note = "start"\nlet a = d.note, b = Object.keys(d)', ['a', 'b']],
    ])('%s', (_, code, names) => expectSameAsNode(code, names))
})

describe('dates in sums and comparisons', () => {
    it.each([
        ['the time between two dates', 'const a = new Date(2024, 0, 1)\nconst b = new Date(2024, 0, 31)\nlet ms = b - a, days = Math.round((b - a) / (1000 * 60 * 60 * 24))', ['ms', 'days']],
        ['earlier and later', 'const a = new Date(2020, 0, 1)\nconst b = new Date(2021, 0, 1)\nlet c = a < b, d = a > b, e = a <= new Date(a), f = a >= b', ['c', 'd', 'e', 'f']],
        ['two dates of the same moment are two objects', 'const a = new Date(5)\nconst b = new Date(5)\nlet c = a === b, d = a == b, e = a.getTime() === b.getTime(), f = a - b === 0', ['c', 'd', 'e', 'f']],
        ['plus makes text', 'const d = new Date(0)\nlet a = d + 1, b = d + "", c = `${d}`, e = d * 1, f = d / 1000, g = -new Date(7)', ['a', 'b', 'c', 'e', 'f', 'g']],
        ['sort by date', 'const list = [new Date(2022, 5, 1), new Date(2020, 0, 1), new Date(2021, 3, 9)]\nlist.sort((a, b) => a - b)\nlet years = list.map(d => d.getFullYear())', ['years', 'list']],
    ])('%s', (_, code, names) => expectSameAsNode(code, names))
})

describe('writing a date', () => {
    it.each([
        ['as text', 'const d = new Date(2024, 2, 10, 14, 5, 9)\nlet a = d.toString(), b = String(d), c = d.toDateString(), e = d.toTimeString(), f = d.toUTCString(), g = d.toISOString(), h = d.toJSON()', ['a', 'b', 'c', 'e', 'f', 'g', 'h']],
        ['for a place', 'const d = new Date(Date.UTC(2024, 2, 10, 14, 5, 9))\nlet a = d.toLocaleDateString("en-US"), b = d.toLocaleTimeString("en-US"), c = d.toLocaleString("en-GB"), e = d.toLocaleDateString("de-DE")', ['a', 'b', 'c', 'e']],
        ['for a place, with options', 'const d = new Date(Date.UTC(2024, 2, 10, 14, 5, 9))\nlet a = d.toLocaleDateString("en-US", { weekday: "long", year: "numeric", month: "long", day: "numeric", timeZone: "UTC" })\nlet b = d.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", timeZone: "UTC" })', ['a', 'b']],
        ['in JSON', 'const d = new Date(0)\nlet a = JSON.stringify(d), b = JSON.stringify({ at: d, list: [d] })', ['a', 'b']],
        ['toISOString of a date that is not valid', 'new Date("x").toISOString()', []],
        ['printed', 'const d = new Date(0)\nconsole.log(d, [d], { d })', []],
    ])('%s', (_, code, names) => expectSameAsNode(code, names))
})
