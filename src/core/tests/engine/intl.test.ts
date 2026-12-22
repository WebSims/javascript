import { describe, expect, it } from 'vitest'
import { buildStepViews } from '@/core/stepViews'
import { expectSameAsNode, runEngine } from '@/core/tests/run'

// Intl: the formatters that write numbers, dates and lists the way a language writes them.
// Each test runs the same code in Node and compares. Every date names its time zone.

describe('Intl formatters', () => {
    it.each([
        ['money', 'const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" })\nlet a = money.format(1234.5), b = money.format(0), c = money.format(-3)', ['a', 'b', 'c']],
        ['numbers of another language', 'let a = new Intl.NumberFormat("de-DE").format(1234567.891), b = new Intl.NumberFormat("en-IN").format(1234567), c = new Intl.NumberFormat("fa-IR").format(12)', ['a', 'b', 'c']],
        ['percent, compact, units and digits', 'let a = new Intl.NumberFormat("en-US", { style: "percent" }).format(0.256), b = new Intl.NumberFormat("en-US", { notation: "compact" }).format(1234567), c = new Intl.NumberFormat("en-US", { style: "unit", unit: "kilometer-per-hour" }).format(50), d = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 }).format(3.14159)', ['a', 'b', 'c', 'd']],
        ['format works off its formatter', 'const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "EUR" })\nconst texts = [5, 12.5, 1000].map(money.format)\nconst { format } = money\nlet a = format(9.99), same = money.format === money.format, other = money.format === new Intl.NumberFormat("en-US").format', ['texts', 'a', 'same', 'other']],
        ['without new', 'let a = Intl.NumberFormat("en-US").format(1500), b = Intl.DateTimeFormat("en-US", { timeZone: "UTC" }).format(new Date(0)), c = typeof Intl.DateTimeFormat().resolvedOptions().timeZone', ['a', 'b', 'c']],
        ['dates', 'const day = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })\nconst date = new Date("2024-03-10T12:00:00Z")\nlet a = day.format(date), b = day.formatToParts(date), c = new Intl.DateTimeFormat("en-GB", { dateStyle: "full", timeStyle: "short", timeZone: "UTC" }).format(date), d = day.format(0)', ['a', 'b', 'c', 'd']],
        ['a range of dates', 'const day = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" })\nlet a = day.formatRange(new Date(0), new Date(86400000 * 40))', ['a']],
        ['lists', 'const and = new Intl.ListFormat("en", { style: "long", type: "conjunction" })\nconst or = new Intl.ListFormat("en", { type: "disjunction" })\nlet a = and.format(["Ana", "Ben", "Cy"]), b = or.format(["tea", "coffee"]), c = and.format([]), d = and.formatToParts(["x", "y"])', ['a', 'b', 'c', 'd']],
        ['plural words', 'const rules = new Intl.PluralRules("en-US")\nconst places = new Intl.PluralRules("en-US", { type: "ordinal" })\nlet a = [0, 1, 2].map(n => rules.select(n)), b = [1, 2, 3, 4].map(n => places.select(n))', ['a', 'b']],
        ['time in words', 'const ago = new Intl.RelativeTimeFormat("en", { numeric: "auto" })\nlet a = ago.format(-1, "day"), b = ago.format(3, "week"), c = new Intl.RelativeTimeFormat("es").format(-2, "hour")', ['a', 'b', 'c']],
        ['texts in the order of a language', 'const names = ["Zoe", "ana", "Émile", "bob"]\nnames.sort(new Intl.Collator("en").compare)\nlet a = new Intl.Collator("en", { sensitivity: "base" }).compare("a", "A"), b = new Intl.Collator("en", { numeric: true }).compare("item 10", "item 9")', ['names', 'a', 'b']],
        ['what a formatter is', 'const f = new Intl.NumberFormat("en-US", { style: "currency", currency: "EUR" })\nlet a = typeof Intl, b = typeof Intl.NumberFormat, c = f instanceof Intl.NumberFormat, d = f instanceof Intl.DateTimeFormat, e = Object.keys(f), g = JSON.stringify(f), h = String(f), i = f.resolvedOptions().currency, j = f.constructor === Intl.NumberFormat, k = String(Intl), l = typeof f.format', ['a', 'b', 'c', 'd', 'e', 'g', 'h', 'i', 'j', 'k', 'l']],
        ['what it throws', 'const seen = []\nfor (const make of [() => new Intl.NumberFormat("en-US", { style: "currency" }), () => new Intl.NumberFormat("en-US", { style: "money" }), () => Intl.PluralRules("en"), () => new Intl.DateTimeFormat("en").format("soon"), () => Intl.NumberFormat.prototype.formatToParts.call({}, 1)]) {\n  try { make() } catch (error) { seen.push(error.name, error instanceof Error) }\n}', ['seen']],
    ])('%s', (_, code, names) => expectSameAsNode(code, names))

    it('reads as one value in the sentences, by its kind and its language', () => {
        const code = 'const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" })\nconst plain = new Intl.NumberFormat()\nconst text = money.format(5)\nconsole.log(money)\n'
        const views = buildStepViews(runEngine(code), code)
        const sentences = views.map(view => view.sentence)
        expect(sentences).toContain('new Intl.NumberFormat("en-US", object) makes a formatter, NumberFormat en-US: its format method writes a number the way that language does.')
        expect(sentences).toContain('money now holds NumberFormat en-US.')
        // with no language given, it writes in the language of this computer
        expect(sentences).toContain(`plain now holds NumberFormat ${new Intl.NumberFormat().resolvedOptions().locale}.`)
        expect(sentences).toContain('money.format(5) is "$5.00".')
        expect(sentences).toContain('Print NumberFormat en-US on the screen.')
    })

    it('is no object card on the stage', () => {
        const code = 'const list = new Intl.ListFormat("en")\nconst text = list.format(["a", "b"])\n'
        const views = buildStepViews(runEngine(code), code)
        expect(JSON.stringify(views[views.length - 1])).not.toContain('"intl"')
        expect(JSON.stringify(views[views.length - 1])).toContain('ListFormat en')
    })
})
