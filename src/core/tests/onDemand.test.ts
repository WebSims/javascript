import fs from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { Layer, StepView, ValueType, createStepViews } from '@/core/stepViews'
import { Call } from '@/core/runTree'
import { runEngine } from '@/core/tests/run'
import { MAX_SHELF_ROWS, OBJECT_HEAD } from '@/core/stepViews/memory'

// The views of a run are built one at a time, when they are asked for, and what belongs to the
// whole run is gathered while the steps are read. Here both are checked against the plain way:
// build the view of every step in order, then look through all of them.

const EXAMPLES_DIR = path.resolve(__dirname, '../../examples')

const examples: [string, string][] = fs.readdirSync(EXAMPLES_DIR)
    .flatMap(name => fs.readdirSync(path.join(EXAMPLES_DIR, name))
        .filter(file => file.endsWith('.js'))
        .map((file): [string, string] => [name, fs.readFileSync(path.join(EXAMPLES_DIR, name, file), 'utf8')]))

// Programs that were examples once: longer, and full of odd corners of the language. The big
// class program is left out, as it was while it was an example.
const PROGRAMS_DIR = path.resolve(__dirname, './programs')
const oldExamples: [string, string][] = fs.readdirSync(PROGRAMS_DIR)
    .filter(file => file.endsWith('.js') && file !== 'class.js')
    .map((file): [string, string] => [`old ${file}`, fs.readFileSync(path.join(PROGRAMS_DIR, file), 'utf8')])

const programs: [string, string][] = [
    ...examples,
    ...oldExamples,
    ['deep calls', 'function fib(n) {\n  if (n <= 1) {\n    return n\n  }\n  return fib(n - 1) + fib(n - 2)\n}\n\nlet result = fib(9)\n'],
    ['objects that grow and shrink', 'const list = []\nfor (let i = 0; i < 6; i++) {\n  list.push({ id: i, tags: [i, i + 1] })\n}\nlist.pop()\ndelete list[0].tags\nconst user = { name: "Ana", pet: null }\nuser.age = 30\nconsole.log(list.length, user)\n'],
    ['callbacks and prints', 'const scores = [3, 8, 5]\nconst doubled = scores.map(function (score) {\n  console.log(score)\n  return score * 2\n})\nconst total = doubled.reduce((sum, score) => sum + score, 0)\nconsole.log(total)\n'],
    ['an error through calls', 'function check(value) {\n  if (value > 2) {\n    throw new Error("too big")\n  }\n  return value\n}\nfunction run(value) {\n  let checked = check(value)\n  return checked + 1\n}\nlet answer\ntry {\n  run(1)\n  run(5)\n} catch (error) {\n  answer = error.message\n} finally {\n  answer = answer + "!"\n}\n'],
    ['an error nobody catches', 'function fail() {\n  let local = 1\n  undefinedName()\n}\nlet before = true\nfail()\nlet after = true\n'],
    ['closures and blocks', 'function makeCounter() {\n  let count = 0\n  return function () {\n    count = count + 1\n    return count\n  }\n}\nconst next = makeCounter()\nlet a = next()\n{\n  let inner = "x"\n  let b = next()\n}\nlet text = `a is ${a}`\nlet nothing\nlet yes = a > 0 && true\n'],
    ['generators that pause', 'function* count() {\n  let n = 1\n  while (n < 3) {\n    yield n\n    n++\n  }\n}\nfunction take(it) {\n  return it.next().value\n}\nconst it = count()\nconst a = take(it)\nfor (const x of it) {\n  console.log(x)\n}\nconst never = count()\nnever.next()\n'],
    ['generators inside generators', 'function* inner() {\n  yield 1\n  return "end"\n}\nfunction* outer() {\n  const got = yield* inner()\n  const sent = yield got\n  try {\n    yield sent\n  } finally {\n    console.log("cleanup")\n  }\n}\nconst it = outer()\nconst list = [it.next().value, it.next().value, it.next("hi").value]\nconst last = it.return(9)\nconst bag = {\n  items: ["a", "b"],\n  *[Symbol.iterator]() {\n    for (const item of this.items) yield item\n  }\n}\nconst [first, ...rest] = bag\nfunction* bank() {\n  let total = 0\n  yield n => { total += n }\n  yield total\n}\nconst money = bank()\nconst add = money.next().value\nadd(5)\nconst total = money.next().value\n'],
    ['classes', 'class Animal {\n  constructor(name) {\n    this.name = name\n  }\n  speak() {\n    return this.name + " speaks"\n  }\n}\nclass Dog extends Animal {\n  speak() {\n    return super.speak() + " woof"\n  }\n}\nconst dog = new Dog("Rex")\nconst said = dog.speak()\n'],
]

// The tree of calls, made by looking through the view of every step.
const treeOf = (views: StepView[]) => {
    const calls = new Map<number, Call & { last: Layer }>()
    let rootId: number | null = null
    for (const view of views) {
        view.layers.forEach((layer, position) => {
            const known = calls.get(layer.id)
            if (known) {
                known.lastStep = view.index
                known.last = layer
                known.cellCount = Math.max(known.cellCount, layer.memory.length)
                return
            }
            const parent = position > 0 ? view.layers[position - 1] : null
            calls.set(layer.id, {
                id: layer.id,
                parentId: parent?.id ?? null,
                site: parent?.focus ?? null,
                title: layer.title,
                depth: layer.depth,
                scopeIndex: layer.scopeIndex,
                codeRange: layer.codeRange,
                // before its scope is made, the main program is only a scroll
                firstStep: layer.isScroll && views.length > 1 ? view.index + 1 : view.index,
                lastStep: view.index,
                last: layer,
                cellCount: layer.memory.length,
                children: [],
            })
            if (parent) calls.get(parent.id)?.children.push(layer.id)
            else if (rootId === null) rootId = layer.id
        })
        // A call that pauses leaves the stack: the step is kept.
        const before = views[view.index - 1]
        for (const id of view.paused.keys()) {
            const call = calls.get(id)
            if (call && !before?.paused.has(id)) call.pauses = [...call.pauses ?? [], view.index]
        }
    }
    // A call that is still paused when the run ends has not ended.
    const end = views[views.length - 1]
    end?.paused.forEach((layer, id) => {
        const call = calls.get(id)
        if (!call) return
        call.lastStep = end.index
        call.last = layer
    })
    return { rootId, calls }
}

// Every type of value that shows at some step.
const typesOf = (views: StepView[]) => {
    const types = new Set<ValueType>()
    for (const view of views) {
        view.flights.forEach(flight => types.add(flight.type))
        view.objects.forEach(object => object.entries.forEach(entry => types.add(entry.type)))
        for (const layer of view.layers) {
            layer.subs.forEach(sub => types.add(sub.type))
            layer.memory.forEach(cell => { if (cell.type !== 'empty') types.add(cell.type) })
            if (layer.result) types.add(layer.result.type)
        }
    }
    return types
}

// The steps in an order that jumps back and forth, the same on every run.
const jumpThrough = (length: number) => {
    const order = Array.from({ length }, (_, index) => index)
    let seed = 7
    for (let index = length - 1; index > 0; index--) {
        seed = (seed * 1103515245 + 12345) % 2147483648
        const other = seed % (index + 1)
        const kept = order[index]
        order[index] = order[other]
        order[other] = kept
    }
    return order
}

describe.each(programs)('the views of a run, built when asked for: %s', (_, code) => {
    const steps = runEngine(code)
    const run = createStepViews(steps, code)
    const inOrder = steps.map((_, index) => run.at(index) as StepView)

    it('has a view for every step, and none past the ends', () => {
        expect(run.length).toBe(steps.length)
        expect(inOrder.every((view, index) => view?.index === index)).toBe(true)
        expect(run.at(-1)).toBeUndefined()
        expect(run.at(steps.length)).toBeUndefined()
        expect(run.at(0.5)).toBeUndefined()
    })

    it('builds the same view of a step whatever was asked for before', () => {
        const jumped = createStepViews(steps, code)
        for (const index of jumpThrough(steps.length)) expect(jumped.at(index)).toEqual(inOrder[index])
        const backward = createStepViews(steps, code)
        for (let index = steps.length - 1; index >= 0; index--) expect(backward.at(index)).toEqual(inOrder[index])
    })

    it('gives the very same view when a step is asked for again', () => {
        const last = steps.length - 1
        expect(run.at(last)).toBe(run.at(last))
    })

    it('knows the tree of calls from reading the steps once', () => {
        const fresh = createStepViews(steps, code)
        const expected = treeOf(inOrder)
        expect(fresh.tree.rootId).toBe(expected.rootId)
        // `last` is not kept: it is built when asked for. Its answer is.
        // The objects a call uses are checked below: the views do not show all of them.
        expect([...fresh.tree.calls.values()].map(call => ({ ...call, objects: undefined })))
            .toEqual([...expected.calls.values()].map(call => ({ ...call, last: undefined, result: call.last.result, objects: undefined })))
        // a call as it ended, asked for before any view was
        for (const call of expected.calls.values()) expect(fresh.lastOf(call.id)).toEqual(call.last)
        expect(fresh.lastOf(-1)).toBeUndefined()
    })

    it('knows the objects a call uses: the ones its variables link to, and the ones values fly to or from', () => {
        for (const view of inOrder) {
            const layer = view.layers[view.layers.length - 1]
            if (!layer) continue
            const used = run.tree.calls.get(layer.id)?.objects
            const flown = view.flights.flatMap(flight => [flight.from, flight.to]).flatMap(anchor => anchor.place === 'object' ? [anchor.ref] : [])
            // The main program has every object beside it, so its links are not kept.
            const linked = layer.depth > 0 ? layer.memory.flatMap(cell => cell.ref !== undefined && cell.kept === undefined ? [cell.ref] : []) : []
            for (const ref of [...flown, ...linked]) expect(used?.has(ref), `step ${view.index}, object ${ref}`).toBe(true)
        }
    })

    it('knows every type of value that shows, and how deep the scopes go', () => {
        expect([...run.types].sort()).toEqual([...typesOf(inOrder)].sort())
        expect(run.maxScopeIndex).toBe(Math.max(0, ...steps.map(step => step.scopeIndex)))
    })

    it('knows the objects at their fullest', () => {
        const loads = new Map<number, number>()
        // A column that would be too tall is not drawn whole: a card counts the objects left out.
        // (Where one small object is left out, it is drawn in place of that card.)
        const countRows = (view: StepView) => view.objects.filter(object => object.more === undefined).reduce((sum, object) => sum + Math.max(1, object.entries.length) + OBJECT_HEAD, 0)
        const isCut = (view: StepView) => view.objects.some(object => object.more !== undefined) || countRows(view) > MAX_SHELF_ROWS
        for (const view of inOrder.filter(item => !isCut(item))) {
            const rows = view.objects.reduce((sum, object) => sum + Math.max(1, object.entries.length), 0)
            if (view.objects.length > 0) loads.set(view.objects.length, Math.max(loads.get(view.objects.length) ?? 0, rows))
        }
        const uncut = run.shelfLoads.filter(load => !load.isCut)
        // An object nothing links to any more leaves the stage. The room is counted with it,
        // so it is enough, and it is exact for a run that lets no object go.
        const letsGo = inOrder.some(view => view.objects.some(object => object.isLoose))
        if (!letsGo) expect(uncut).toEqual([...loads].map(([objects, rows]) => ({ objects, rows })))
        else if (!run.shelfLoads.some(load => load.isCut)) {
            for (const [objects, rows] of loads) expect(uncut.some(load => load.objects >= objects && load.rows >= rows), `${objects} objects, ${rows} rows`).toBe(true)
        }
        // Such a column has one entry, with room for what each of its steps draws.
        const cut = run.shelfLoads.filter(load => load.isCut)
        if (inOrder.some(isCut)) expect(cut).toHaveLength(1)
        else if (!letsGo) expect(cut).toHaveLength(0)
        for (const view of inOrder.filter(isCut)) {
            expect(countRows(view)).toBeLessThanOrEqual(cut[0].rows)
        }
    })
})

describe('a run with no steps', () => {
    it('has no views and no calls', () => {
        const run = createStepViews([], '')
        expect(run.length).toBe(0)
        expect(run.at(0)).toBeUndefined()
        expect(run.tree).toEqual({ rootId: null, calls: new Map() })
        expect(run.shelfLoads).toEqual([])
    })
})
