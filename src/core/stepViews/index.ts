import * as ESTree from 'estree'
import { ExecStep, ExecStepType, Heap, HeapObject, JSValue, Scope, isHole } from '@/core/types'
import type { Call, RunTree } from '@/core/runTree'
import { findKeptScopes } from '@/core/reach'
import { listHeapChanges } from '@/core/heapChanges'
import type { Crowd, KeptMemory, Layer, MemoryCell, ScrollItem, ShelfLoad, Shown, StepView, StepViews, ValueChange, ValueType } from '@/core/stepViews/types'
import { MAX_ITEMS, Memory, formatEntry, formatValue, getValueType, isEmptyScope, isTdz, listEntries, listRowKeys, showValue } from '@/core/stepViews/values'
import { ChoiceNode, Deciders, HEADED, LoopPlace, Member, RangedNode, findBlockWords, findDeciders, findJumps, findTargets, findHeads, findMembers, findTests, getRootRange, isInside, makeDeciders, outermostSubs, rangeKey, renderWithSubs, squash } from '@/core/stepViews/code'
import { CUT_GAPS, MAX_SHELF_ROWS, OBJECT_HEAD, collectObjects, getCutRows, countRows, findNeededObjects, findNeededRows, findVariable, getChangedCells, getReadScope, groupScopesByLayer, showWas, toCell, topOfMemval } from '@/core/stepViews/memory'
import { FrameState, Kept, Reader, Reading, StepMoment, StepNote, Tools, copyReading, nameOf } from '@/core/stepViews/reading'
import { readCall, readHoisting, readScopeClosing, readScopeOpening, readScriptEnd, readScriptStart } from '@/core/stepViews/readCards'
import { readEvaluated, readEvaluating, readExecuted, readExecuting } from '@/core/stepViews/readLines'
import { readJob, readSettle, viewQueues } from '@/core/stepViews/readQueues'
import { readPause, readResume } from '@/core/stepViews/readPauses'
import { findCurrentItems, markCurrentItems } from '@/core/stepViews/readItems'
import { refOfBuilt, withBuilt } from '@/core/stepViews/building'
import { withDropped, withTaken } from '@/core/stepViews/taken'
import { countCrowd } from '@/core/stepViews/crowd'
import { LastUses, describeLetGo, findCut, findLoose, keepLinked, noteShown, noteUses } from '@/core/stepViews/loose'
import { MAX_SCROLLS, collectScrolls, createMarks, findMarked } from '@/core/stepViews/scrolls'
import { Level, say, withLevel } from '@/core/stepViews/level'

// Turns the engine's steps into what the stage shows at each step:
// one layer per running part of the code (the main program, then one per function call),
// each with its code rewritten in place as parts get values, and its own memory.
// Every engine step gets one plain sentence.
//
// A run can have very many steps, so the views are not all built up front. The steps are read
// once, which is cheap, and the view of a step is built when it is asked for (createStepViews).

export type * from '@/core/stepViews/types'
export { formatValue } from '@/core/stepViews/values'

// The key of a list of views is no more than this many steps before any step.
// How many of a variable's values its history gives, and how many steps it looks at to find them.
const HISTORY_LIMIT = 8
const HISTORY_SEARCH = 240
const KEYFRAME_GAP = 256
// A key costs more when many calls wait on each other, so then the keys stand further apart.
const KEYFRAME_GAP_PER_LAYER = 16
// How many views, and how many finished calls, are kept ready after they were asked for.
const KEPT_VIEWS = 128
// how many steps keep their list of objects that nothing links to
const KEPT_LOOSE = 8
// A run that makes no more objects than this gives each of them a character for good.
const FEW_OBJECTS = 8
// how many of the steps that make a function are looked at for the room the scrolls take
const MAX_LOOKS = 60
const KEPT_CALLS = 4096

// Keeps the last `size` things it was given, by number.
const createKeeper = <T>(size: number) => {
    const kept = new Map<number, T>()
    return {
        get: (key: number) => {
            const value = kept.get(key)
            if (value === undefined) return undefined
            // asked for again: it stays the longest
            kept.delete(key)
            kept.set(key, value)
            return value
        },
        set: (key: number, value: T) => {
            kept.set(key, value)
            if (kept.size > size) kept.delete(kept.keys().next().value as number)
        },
    }
}

const NO_KEPT = new Map<number, KeptMemory>()
const NO_PAUSED = new Map<number, Layer>()

// Who reads each kind of step.
const READERS: Record<ExecStepType, Reader> = {
    script_execution: readScriptStart,
    push_scope: readScopeOpening,
    hoisting: readHoisting,
    function_call: readCall,
    pop_scope: readScopeClosing,
    executing: readExecuting,
    evaluating: readEvaluating,
    evaluated: readEvaluated,
    executed: readExecuted,
    pause: readPause,
    resume: readResume,
    script_executed: readScriptEnd,
    job: readJob,
    settle: readSettle,
}

// `level` picks the words of the sentences: plain ones for a beginner, JavaScript's own for an
// advanced learner. `inLevel` gives the same run with the words of another level.
export const createStepViews = (steps: ExecStep[], code: string, level: Level = 'beginner'): StepViews => withLevel(level, () => {
    const heads = steps.length ? findHeads(steps[0].node as ESTree.Node) : new Map<ESTree.Node, ESTree.Node>()
    const tests = steps.length ? findTests(steps[0].node as ESTree.Node) : new Map<ESTree.Node, ChoiceNode>()
    const built = new Map<number, number>()
    const { jumps, nests } = steps.length ? findJumps(steps[0].node as ESTree.Node) : { jumps: new Map<ESTree.Node, ESTree.Node>(), nests: new Map<ESTree.Node, LoopPlace>() }
    const deciders: Deciders = steps.length ? findDeciders(steps[0].node as ESTree.Node, code) : makeDeciders()
    const members = steps.length ? findMembers(steps[0].node as ESTree.Node, code) : new Map<ESTree.Node, Member>()
    const blockWords = steps.length ? findBlockWords(steps[0].node as ESTree.Node) : new Map<ESTree.Node, string>()
    // Each printed line, written as it was when printed: a later change to the object does not change it.
    const printed: string[] = []
    const types = new Set<ValueType>()
    // Set while the steps are read for the first time: the types of the values that show.
    let seen: Set<ValueType> | null = null

    // Every call of the run, filled in while the steps are read for the first time.
    const calls = new Map<number, Call>()
    // The scopes that ended and were kept: the call each belonged to, and their numbers in the
    // order they ended. Filled in while the steps are read for the first time.
    const owners = new Map<number, number>()
    const marks = createMarks(members)
    const numbers = Object.assign(new Map<number, number>(), { marks })
    // the functions that have a scroll, in the order they were made
    const functions: { ref: number, madeAt: number }[] = []
    // The scopes that belong to a part of the code, like a loop: what that part is, by the id
    // of the scope. Filled in while the steps are read for the first time.
    const blocks = new Map<number, string>()

    const keptOf = new WeakMap<Memory, Kept | null>()
    const findKept = (memory: Memory): Kept | null => {
        const known = keptOf.get(memory)
        if (known !== undefined) return known
        const ids = Object.keys(memory.ended)
        let kept: Kept | null = null
        if (ids.length > 0) {
            const { ended, heap, scopes } = memory
            const alive = findKeptScopes(memory)
            const byOwner = new Map<number, Scope[]>()
            for (const id of ids) {
                const owner = owners.get(Number(id))
                if (owner === undefined) continue
                const list = byOwner.get(owner)
                if (list) list.push(ended[Number(id)])
                else byOwner.set(owner, [ended[Number(id)]])
            }
            // The functions that use a kept scope, each with the calls whose memory they keep.
            const keepers = new Map<number, Set<number>>()
            for (const refText of Object.keys(heap)) {
                const object = heap[Number(refText)]
                if (object.type !== 'function') continue
                let scope: Scope | undefined = ended[object.scopeId]
                while (scope) {
                    const owner = owners.get(scope.id)
                    if (owner !== undefined && alive.has(scope.id)) {
                        const kept = keepers.get(Number(refText))
                        if (kept) kept.add(owner)
                        else keepers.set(Number(refText), new Set([owner]))
                    }
                    scope = scope.parentId === null ? undefined : ended[scope.parentId]
                }
            }
            const users = new Map<number, string[]>()
            const note = (name: string, value: JSValue) => {
                const kept = value.type === 'reference' ? keepers.get(value.ref) : undefined
                kept?.forEach(owner => {
                    const names = users.get(owner)
                    if (!names) users.set(owner, [name])
                    else if (!names.includes(name)) names.push(name)
                })
            }
            if (keepers.size > 0) {
                for (const scope of scopes) for (const [name, variable] of Object.entries(scope.variables)) note(name, variable.value)
                for (const refText of Object.keys(heap)) {
                    const object = heap[Number(refText)]
                    if (object.type !== 'object' || object.builtin) continue
                    for (const [key, value] of Object.entries(object.properties)) note(key, value)
                }
            }
            kept = { alive, byOwner, users }
        }
        keptOf.set(memory, kept)
        return kept
    }

    // A loop asks for the code of the same node round after round, so each is squashed once.
    const sources = new WeakMap<ESTree.Node, string>()
    const src = (node: ESTree.Node) => {
        let text = sources.get(node)
        if (text === undefined) {
            text = squash(code.slice((node as RangedNode).range[0], (node as RangedNode).range[1]))
            sources.set(node, text)
        }
        return text
    }
    const show = (value: JSValue | undefined, memory: Memory) => showValue(value, memory, numbers)
    // The variables of one scope, as memory shows them at a step.
    const toCells = (scope: Scope, step: ExecStep, changed: Set<string>, readScope: number, kept?: number): MemoryCell[] => {
        const readName = readScope === scope.id && step.node.type === 'Identifier' ? (step.node as ESTree.Identifier).name : null
        return Object.entries(scope.variables).map(([name, variable]) => {
            const cell = toCell(name, variable.value, scope.id, step.memorySnapshot, numbers, changed.has(`${scope.id}:${name}`), readName === name)
            const block = blocks.get(scope.id)
            if (block) cell.block = block
            if (variable.declarationType === 'const') cell.locked = true
            if (cell.changed && step.memoryChange.type !== 'write_variable') cell.isMade = true
            if (cell.changed && cell.type !== 'empty') {
                // what it held until this step
                const before = steps[step.index - 1]
                const was = before && showWas(findVariable(before.memorySnapshot, scope.id, name), { text: cell.value, type: cell.type, ref: cell.ref }, before, numbers)
                if (was) cell.was = was
            }
            return kept === undefined ? cell : { ...cell, kept }
        })
    }
    // The call whose memory holds a scope: one that runs, or the one that left the scope behind.
    const findOwner = (frames: FrameState[], step: ExecStep, scopeIndex: number, scopeId: number | undefined) => {
        if (scopeIndex < 0) return scopeId === undefined ? undefined : owners.get(scopeId)
        const layerIndex = groupScopesByLayer(step.memorySnapshot.scopes).findIndex(group => group.some(item => item.scopeIndex === scopeIndex))
        return frames[layerIndex]?.id
    }
    // Where a variable lives that is not in a scope on the stack, for a sentence: in memory kept
    // from a scope that ended, or in the memory of a call that has paused.
    const keptPlace = (owner: number, { frames, paused }: Reading) => {
        const running = frames.find(frame => frame.id === owner)
        if (running) return running === frames[frames.length - 1] ? say('the memory kept here', 'a closure scope of this call') : say(`${nameOf(running)}'s kept memory`, `a closure scope of ${nameOf(running)}`)
        for (const frame of paused.values()) if (frame.id === owner) return say(`the memory of ${frame.title}, which is paused`, `the scope of ${frame.title}, which is suspended`)
        const title = calls.get(owner)?.title
        return say(`the memory kept from ${title ?? 'an earlier call'}`, `the closure of ${title ?? 'an earlier call'}`)
    }
    const setSub = (frame: FrameState, range: [number, number], shown: Shown) => {
        frame.subs.set(rangeKey(range), { range, ...shown })
        seen?.add(shown.type)
    }

    const toLayer = (frame: FrameState, depth: number, isTop: boolean, step: ExecStep, groups: ReturnType<typeof groupScopesByLayer>, readScope: number, focusOverride: [number, number] | null): Layer => {
        const changed = getChangedCells(step)
        const memory: MemoryCell[] = []
        // First what the call keeps of blocks that have ended, then what it holds now.
        const kept = findKept(step.memorySnapshot)
        for (const scope of kept?.byOwner.get(frame.id) ?? []) {
            if (kept?.alive.has(scope.id)) memory.push(...toCells(scope, step, changed, readScope, numbers.get(scope.id)))
        }
        // A variable of a block stands in front of one of the same name around it.
        const inFront = new Map<string, string>()
        const held: MemoryCell[][] = []
        for (const { scope } of [...(groups[depth] || [])].reverse()) {
            const cells = toCells(scope, step, changed, readScope)
            for (const cell of cells) {
                const hiddenBy = inFront.get(cell.name)
                if (hiddenBy) cell.hiddenBy = hiddenBy
            }
            for (const cell of cells) if (cell.block && !inFront.has(cell.name)) inFront.set(cell.name, cell.block)
            held.unshift(cells)
        }
        memory.push(...held.flat())
        // The variable the line of this card puts a value in: the one in front, of this call.
        const targets = frame.root ? findTargets(frame.root) : []
        for (const cell of memory) if (targets.includes(cell.name) && !cell.hiddenBy && cell.kept === undefined) cell.isTarget = true
        const node = step.node as RangedNode
        const isFunctionBody = frame.headerRange !== null && ['push_scope', 'hoisting'].includes(step.type) && node.range[0] > frame.headerRange[1] && node.range[0] <= frame.headerRange[1] + 2
        let nodeFocus = node.range && isInside(node.range, frame.codeRange) && node.type !== 'Program' ? node.range : null
        if (isFunctionBody) nodeFocus = frame.headerRange
        if (nodeFocus && HEADED.includes(node.type)) nodeFocus = getRootRange(code, node)
        if (focusOverride) nodeFocus = focusOverride
        // The scopes around the function's code that have ended: their memory was kept for it.
        const { scopes, ended } = step.memorySnapshot
        const uses: number[] = []
        let around = groups[depth]?.[0]?.scope.parentId ?? null
        while (kept && around !== null) {
            const id: number = around
            const owner = ended[id] ? owners.get(id) : undefined
            if (owner !== undefined && owner !== frame.id && !uses.includes(owner)) uses.push(owner)
            around = (ended[id] ?? scopes.find(scope => scope.id === id))?.parentId ?? null
        }
        const subs = outermostSubs(frame.subs.values(), frame.codeRange)
        const skipped = (frame.choices ?? []).flatMap(choice => choice.skipped ? [choice.skipped] : [])
        // The step that works a test out shows the value in its place: the mark comes after.
        const traces = frame.traces ?? []
        const answers = [
            ...traces.flatMap(({ answer }) => answer ? [{ at: answer.range[1], isYes: answer.isYes, isPast: true }] : []),
            ...(frame.choices ?? []).flatMap(({ answer }) =>
                answer && !subs.some(sub => sub.range[0] <= answer.range[0] && sub.range[1] >= answer.range[1]) ? [{ at: answer.range[1], isYes: answer.isYes }] : []),
        ]
        const errors = [
            ...traces.flatMap(trace => trace.failedAt === undefined ? [] : [{ at: trace.failedAt, isPast: true }]),
            ...(frame.choices ?? []).flatMap(choice => choice.failedAt === undefined ? [] : [{ at: choice.failedAt }]),
            ...(frame.failedAt === undefined ? [] : [{ at: frame.failedAt }]),
        ]
        const passed = traces.flatMap(trace => trace.skipped ? [trace.skipped] : [])
        const endedLoops = traces.flatMap(trace => trace.rounds === undefined ? [] : [{ at: trace.range[0], rounds: trace.rounds }])
        const mark = frame.fn === undefined ? undefined : marks.get(frame.fn)
        const loops = (frame.loops ?? []).filter(loop => loop.rounds > 0).map(loop => ({ at: (loop.node as RangedNode).range[0], round: loop.rounds }))
        return {
            ...(uses.length > 0 ? { uses } : null),
            ...(skipped.length > 0 ? { skipped } : null),
            ...(answers.length > 0 ? { answers } : null),
            ...(loops.length > 0 ? { loops } : null),
            ...(errors.length > 0 ? { errors } : null),
            ...(passed.length > 0 ? { passed } : null),
            ...(endedLoops.length > 0 ? { endedLoops } : null),
            id: frame.id,
            depth,
            scopeIndex: groups[depth]?.[0]?.scopeIndex ?? depth,
            title: frame.title,
            ...(mark ? { fn: { ref: frame.fn as number, mark } } : null),
            ...(step.type === 'script_execution' ? { isScroll: true } : null),
            codeRange: frame.codeRange,
            subs,
            covered: [...frame.subs.values()].filter(sub => isInside(sub.range, frame.codeRange) && !subs.includes(sub)),
            focus: isTop ? nodeFocus : frame.waitingAt,
            line: frame.root ? renderWithSubs(code, getRootRange(code, frame.root), frame.subs.values()) : '',
            lineRange: frame.root ? getRootRange(code, frame.root) : null,
            memory,
            status: frame.status,
            waitingFor: frame.waitingFor,
            result: frame.resultShown,
            failed: frame.failedAt !== undefined ? true : undefined,
        }
    }

    const blockOf = (scopeId: number | undefined) => scopeId === undefined ? undefined : blocks.get(scopeId)
    const tools: Tools = { code, heads, tests, jumps, nests, built, deciders, members, numbers, src, show, setSub, noteType: type => { seen?.add(type) }, findOwner, keptPlace, findKept, blockOf, toLayer }

    // Reads one step: moves `reading` on by it, and says what the step does. `before` is the
    // step before it. The card of a call that closes is only built when `wantsLeaving`.
    const read = (reading: Reading, step: ExecStep, before: ExecStep | undefined, wantsLeaving: boolean): StepNote => {
        const frames = reading.frames
        const value = topOfMemval(step)
        const note: StepNote = { sentence: '', flights: [], leaving: null, focusOverride: null }
        // An if or a try that finished one step ago is a trace now: the code it did not run
        // stays faded. A switch leaves none: the cases after its `break` did not run either,
        // and nothing notes them.
        const top = frames[frames.length - 1] as FrameState | undefined
        if (top?.choices?.some(choice => choice.isOver)) {
            const over = top.choices.filter(choice => choice.isOver && (choice.node.type === 'IfStatement' || choice.node.type === 'TryStatement'))
            top.traces = [...(top.traces ?? []), ...over.map(({ node, skipped, answer, failedAt }) => ({ range: (node as RangedNode).range, skipped, ...(answer ? { answer } : null), ...(failedAt === undefined ? null : { failedAt }) }))]
            top.choices = top.choices.filter(choice => !choice.isOver)
        }
        READERS[step.type](tools, new StepMoment(reading, frames[frames.length - 1], step, before, value, wantsLeaving, note))
        reading.printed += step.consoleAdded?.length ?? 0
        reading.markedAt = note.focusOverride
        return note
    }

    // A call that has paused, as it stands at a step: its code as it was, its memory as it is now.
    const toPausedLayer = (pauseId: number, frame: FrameState, step: ExecStep, readScope: number): Layer => {
        const call = calls.get(frame.id)
        const depth = call?.depth ?? 1
        const groups: ReturnType<typeof groupScopesByLayer> = []
        groups[depth] = (step.memorySnapshot.paused[pauseId]?.scopes ?? []).map(scope => ({ scope, scopeIndex: call?.scopeIndex ?? depth }))
        return toLayer(frame, depth, false, step, groups, readScope, null)
    }

    // The view of a step, from the reading right after that step.
    let output: string[] = []
    const lastKept = new Map<number, { text: string, memory: KeptMemory }>()
    const lastPaused = new Map<number, { text: string, layer: Layer }>()
    const toView = (reading: Reading, step: ExecStep, note: StepNote): StepView => {
        const groups = groupScopesByLayer(step.memorySnapshot.scopes)
        const readScope = getReadScope(step)
        const last = reading.frames.length - 1
        // Steps between two prints show the very same lines.
        if (output.length !== reading.printed) output = printed.slice(0, reading.printed)
        const found = findKept(step.memorySnapshot)
        let kept = NO_KEPT
        if (found) {
            const changed = getChangedCells(step)
            const running = new Set(reading.frames.map(frame => frame.id))
            for (const [owner, scopes] of found.byOwner) {
                // A call that still runs shows what it keeps in its own memory.
                if (running.has(owner)) continue
                const memory: KeptMemory = {
                    cells: scopes.flatMap(scope => toCells(scope, step, changed, readScope, found.alive.has(scope.id) ? numbers.get(scope.id) : undefined)),
                    users: scopes.some(scope => found.alive.has(scope.id)) ? found.users.get(owner) ?? [] : [],
                }
                // The same memory as at the step before is the very same thing, so its card is not drawn again.
                const text = JSON.stringify(memory)
                const last = lastKept.get(owner)
                if (kept === NO_KEPT) kept = new Map()
                if (last?.text === text) kept.set(owner, last.memory)
                else {
                    lastKept.set(owner, { text, memory })
                    kept.set(owner, memory)
                }
            }
        }
        let paused = NO_PAUSED
        if (reading.paused.size > 0) {
            paused = new Map()
            for (const [pauseId, frame] of reading.paused) {
                const layer = toPausedLayer(pauseId, frame, step, readScope)
                // The same look as at the step before is the very same thing, so its card is not drawn again.
                const text = JSON.stringify(layer)
                const last = lastPaused.get(frame.id)
                if (last?.text === text) paused.set(frame.id, last.layer)
                else {
                    lastPaused.set(frame.id, { text, layer })
                    paused.set(frame.id, layer)
                }
            }
        }
        const spots = findCurrentItems(reading, note)
        const layers = reading.frames.map((frame, depth) => toLayer(frame, depth, depth === last, step, groups, readScope, depth === last ? note.focusOverride : null))
        // An object nothing links to any more is on the stage for one last step, and then gone.
        // Not while the stage itself still shows a link to it, as in memory that is kept.
        const shownLayers = [...layers, ...paused.values(), ...(note.leaving ? [note.leaving] : [])]
        const loose = keepLinked(step, looseAt(step.index), [
            ...shownLayers.flatMap(layer => [...layer.memory, ...layer.subs, ...(layer.result ? [layer.result] : [])]),
            ...[...kept.values()].flatMap(memory => memory.cells),
            // a function stays while a call of it runs
            ...shownLayers.flatMap(layer => layer.fn ? [layer.fn] : []),
        ])
        const before = step.index > 0 ? looseAt(step.index - 1) : loose
        const gone = loose === looseAt(step.index) ? before : new Set([...before].filter(ref => loose.has(ref)))
        // The new array of a map or a filter that runs shows while it grows.
        const buildings = reading.frames.flatMap(frame => frame.building ? [frame.building] : [])
        // The item a pop or a shift takes out shows for this one step more.
        const shown = withDropped(withTaken(withBuilt(step, buildings, built, note.added), note.taken), steps[step.index - 1], note.dropped)
        const objects = collectObjects(shown, steps[step.index - 1], numbers, src, findNeededRows(note.flights, spots), findNeededObjects(shown, note.flights, spots, layers), gone)
        for (const building of buildings) {
            const object = objects.find(item => item.ref === refOfBuilt(built, building) && item.more === undefined)
            if (object) object.from = `${building.method} builds it`
        }
        const { taken: left, dropped } = note
        const lost = dropped && objects.find(item => item.ref === dropped.ref && item.more === undefined)?.entries.find(entry => entry.id === dropped.key && entry.more === undefined)
        if (lost) lost.isLeaving = true
        if (left) {
            for (const entry of objects.find(item => item.ref === left.ref && item.more === undefined)?.entries ?? []) {
                const place = entry.more === undefined && /^\d+$/.test(entry.key) ? Number(entry.key) : -1
                if (place >= left.index && place < left.index + left.values.length) entry.isLeaving = true
            }
            // two cards named "array" side by side: this one is what the splice took out
            const into = left.into === undefined ? undefined : objects.find(item => item.ref === left.into && item.more === undefined)
            if (into) into.from = 'splice took this out'
        }
        const scrolls = collectScrolls(step, {
            marks,
            refs: functions.filter(item => item.madeAt <= step.index).map(item => item.ref),
            members,
            gone,
            ...findMarked(shownLayers, note.flights, [...kept.values()], objects),
        })
        // the object whose last link this very step took away: the sentence says so
        const taken = findCut(step, steps[step.index - 1])
        let cut: number | undefined
        for (const object of objects) {
            if (object.more !== undefined || !loose.has(object.ref)) continue
            object.isLoose = true
            if (object.ref !== taken) continue
            object.isCut = true
            cut = taken
        }
        for (const scroll of scrolls) {
            const keeps = show({ type: 'reference', ref: scroll.ref }, step.memorySnapshot).keeps
            if (keeps !== undefined) scroll.keeps = keeps
            if (!loose.has(scroll.ref)) continue
            scroll.isLoose = true
            if (scroll.ref !== taken) continue
            scroll.isCut = true
            cut = taken
        }
        const called = step.type === 'function_call' ? reading.pendingCall?.fn : undefined
        const mark = called === undefined ? undefined : marks.get(called)
        return {
            index: step.index,
            sentence: note.sentence + describeLetGo(step, cut),
            calling: called !== undefined && mark ? { ref: called, mark, layerId: layers[layers.length - 1].id } : null,
            layers,
            leaving: note.leaving,
            flights: note.flights,
            objects: markCurrentItems(objects, spots),
            scrolls,
            output,
            kept,
            paused,
            queues: usesQueues ? viewQueues(tools, step, steps[step.index - 1], reading) : null,
        }
    }

    // The objects nothing links to at a step. The last few answers are remembered: the view of
    // a step asks for its own step and for the one before.
    const lastUses: LastUses = new Map()
    const lastShown: LastUses = new Map()
    const looseSets = new Map<number, Set<number>>()
    const looseAt = (index: number) => {
        const known = looseSets.get(index)
        if (known) return known
        const loose = findLoose(steps[index], lastUses, lastShown)
        if (looseSets.size >= KEPT_LOOSE) looseSets.delete(looseSets.keys().next().value as number)
        looseSets.set(index, loose)
        return loose
    }

    /* The first reading: what belongs to the whole run */

    const tree: RunTree = { rootId: null, calls }
    const shelfLoads: ShelfLoad[] = []
    // The objects that stand beside the main program at the step that is read, and the rows of each.
    let shelf = { objects: 0, rows: 0, rowsOf: new Map<number, number>(), sizes: [] as number[] }
    // the objects the stage draws, and the first step each is there
    const births = new Map<number, number>()
    // how many variables each call keeps in scopes that have ended
    const keptCells = new Map<number, number>()
    const keys: { index: number, reading: Reading }[] = []
    let maxScopeIndex = 0
    let widestCell = 0
    let usesQueues = false

    // The variables a scope holds, counted once: a snapshot shares a scope until it changes.
    const cellCounts = new WeakMap<Scope, number>()
    const countCells = (scope: Scope, heap: Heap) => {
        let count = cellCounts.get(scope)
        if (count === undefined) {
            const names = Object.keys(scope.variables)
            count = names.length
            cellCounts.set(scope, count)
            for (const name of names) {
                const { value, declarationType } = scope.variables[name]
                // the lock of a const stands beside its name
                const named = name.length + (declarationType === 'const' ? 2 : 0)
                let held = 0
                if (!isTdz(value)) {
                    const type = getValueType(value, heap)
                    types.add(type)
                    // A text is shown with its quotes, and a link counts as the word for what it leads to.
                    held = value.type !== 'primitive' ? type.length + 2 : typeof value.value === 'string' ? value.value.length + 2 : formatValue(value, heap).length
                }
                widestCell = Math.max(widestCell, named, held)
            }
        }
        return count
    }
    // The objects the variables of a scope link to, found once in the same way.
    const scopeLinks = new WeakMap<Scope, number[]>()
    const findLinks = (scope: Scope) => {
        let links = scopeLinks.get(scope)
        if (!links) {
            links = Object.values(scope.variables).flatMap(variable => !isTdz(variable.value) && variable.value.type === 'reference' ? [variable.value.ref] : [])
            scopeLinks.set(scope, links)
        }
        return links
    }
    // A long array is copied at each change, so its kinds of values are read from both ends
    // only: a new kind shows up where items are added.
    const sampleItems = (elements: JSValue[]) => elements.length <= 2 * MAX_ITEMS ? elements : [...elements.slice(0, MAX_ITEMS), ...elements.slice(-MAX_ITEMS)]
    // The same for the rows of an object.
    const rowCounts = new WeakMap<HeapObject, number>()
    const countObjectRows = (object: HeapObject, heap: Heap) => {
        let rows = rowCounts.get(object)
        if (rows === undefined) {
            rows = countRows(object)
            rowCounts.set(object, rows)
            if (rows === 0) {
                // not drawn: a function, or an object JavaScript keeps to itself
            } else if (object.promise) {
                if (object.promise.status !== 'pending') types.add(getValueType(object.promise.value, heap))
            } else {
                // What its rows show: items, entries, or properties. A getter or setter shows as a function.
                const isCollection = object.type === 'object' && object.kind
                const values = object.type === 'array' ? sampleItems(object.elements).filter(element => !isHole(element))
                    : isCollection ? listEntries(object).flatMap(([key, value]) => value ? [value] : [key])
                        : listRowKeys(object).filter(key => !object.flags?.[key]?.accessor).map(key => object.properties[key])
                for (const value of values) types.add(getValueType(value, heap))
                if (object.flags && Object.values(object.flags).some(flags => flags.accessor)) types.add('function')
            }
        }
        return rows
    }

    const reading: Reading = { frames: [], nextFrameId: 0, pendingCall: null, printed: 0, paused: new Map(), asyncCalls: new Map(), closedAsync: null, markedAt: null }
    seen = types
    for (const step of steps) {
        const before = steps[step.index - 1]
        const lastKey = keys[keys.length - 1]
        if (!lastKey || step.index - lastKey.index >= Math.max(KEYFRAME_GAP, reading.frames.length * KEYFRAME_GAP_PER_LAYER)) {
            keys.push({ index: step.index, reading: copyReading(reading) })
        }

        const depthBefore = reading.frames.length
        const closing = reading.frames[depthBefore - 1]
        const { scopes, heap, ended, queues } = step.memorySnapshot

        // Something waits to run later: the stage lists the queues, with the values the jobs will get.
        if (before && queues !== before.memorySnapshot.queues) {
            usesQueues = true
            for (const job of queues.jobs) if (job.value) types.add(getValueType(job.value, heap))
        }

        // A scope ended and is kept: it belongs to the call that ran until now, which may need
        // more room for it.
        if (before && ended !== before.memorySnapshot.ended && closing) {
            for (const id in ended) {
                if (owners.has(Number(id))) continue
                owners.set(Number(id), closing.id)
                if (!isEmptyScope(ended[id])) numbers.set(Number(id), numbers.size)
                keptCells.set(closing.id, (keptCells.get(closing.id) ?? 0) + Object.keys(ended[id].variables).length)
            }
        }

        // A scope that belongs to a loop, an if or another part of the code: its variables say so.
        // A loop gets a fresh copy of its scope for each round, which is still the same part.
        if (step.memoryChange.type === 'push_scope' && step.memoryChange.scope.type === 'block') {
            const words = blockWords.get(step.node as ESTree.Node) ?? (step.node.type === 'BlockStatement' ? 'block' : undefined)
            if (words) blocks.set(step.memoryChange.scope.id, words)
        } else if (before && scopes !== before.memorySnapshot.scopes) {
            scopes.forEach((scope, index) => {
                const old = before.memorySnapshot.scopes[index]
                if (old && old.id !== scope.id && scope.type === 'block' && old.type === 'block' && scope.parentId === old.parentId && !blocks.has(scope.id)) {
                    const words = blocks.get(old.id)
                    if (words) blocks.set(scope.id, words)
                }
            })
        }

        // A new function gets its mark before the step is read: the step may show it already.
        if (!before || heap !== before.memorySnapshot.heap) {
            const made = (before && listHeapChanges(heap, before.memorySnapshot.heap)) ?? Object.keys(heap).map(Number)
            for (const ref of marks.note(heap, made.sort((a, b) => a - b))) functions.push({ ref, madeAt: step.index })
        }

        const note = read(reading, step, before, false)
        noteUses(lastUses, step)
        noteShown(lastShown, reading.frames[reading.frames.length - 1], note.flights, step, before)
        const { frames } = reading
        note.flights.forEach(flight => types.add(flight.type))
        for (const entry of step.consoleAdded ?? []) printed.push(formatEntry(entry, heap))
        if (step.scopeIndex > maxScopeIndex) maxScopeIndex = step.scopeIndex

        // A call paused or was woken up: it is still the same call. The main program keeps its
        // place on the stack when it waits at an await of its own, so nothing is noted for it.
        if (step.memoryChange.type === 'pause_call' && step.memoryChange.kind !== 'main') {
            const call = calls.get(closing.id)
            if (call) (call.pauses ??= []).push(step.index)
            // Its memory is off the stack: a function made in it still finds its variables there.
            for (const scope of step.memorySnapshot.paused[step.memoryChange.id]?.scopes ?? []) owners.set(scope.id, closing.id)
        } else if (step.type === 'resume') {
            // nothing new to note
        } else if (frames.length > depthBefore) {
            const frame = frames[frames.length - 1]
            const parent = frames[frames.length - 2]
            const depth = frames.length - 1
            calls.set(frame.id, {
                id: frame.id,
                parentId: parent?.id ?? null,
                site: parent?.waitingAt ?? null,
                title: frame.title,
                depth,
                scopeIndex: groupScopesByLayer(scopes)[depth]?.[0]?.scopeIndex ?? depth,
                codeRange: frame.codeRange,
                firstStep: step.index,
                lastStep: step.index,
                cellCount: 0,
                children: [],
            })
            // The card of the main program opens with its scope. Until then there is only its scroll.
            if (step.type === 'script_execution' && steps.length > step.index + 1) (calls.get(frame.id) as Call).firstStep = step.index + 1
            if (parent) calls.get(parent.id)?.children.push(frame.id)
            else if (tree.rootId === null) tree.rootId = frame.id
        } else if (frames.length < depthBefore) {
            const call = calls.get(closing.id)
            if (call) {
                call.lastStep = step.index - 1
                call.result = closing.resultShown
                call.cellCount = Math.max(call.cellCount, keptCells.get(call.id) ?? 0)
            }
        }

        // The objects the running call uses: a value flies to or from one of them, or the step
        // makes or changes one.
        const runner = frames.length > 0 ? calls.get(frames[frames.length - 1].id) : undefined
        if (runner) {
            const change = step.memoryChange
            const touch = (ref: number) => (runner.objects ??= new Set<number>()).add(ref)
            for (const flight of note.flights) {
                if (flight.from.place === 'object') touch(flight.from.ref)
                if (flight.to.place === 'object') touch(flight.to.ref)
            }
            if (change.type === 'create_heap_object' || change.type === 'write_property' || change.type === 'delete_property') touch(change.ref)
        }

        // The most variables each call ever holds. Block scopes belong to the call around them.
        if (!before || scopes !== before.memorySnapshot.scopes || frames.length !== depthBefore) {
            let depth = -1
            let count = 0
            const keep = () => {
                const call = depth >= 0 && frames[depth] ? calls.get(frames[depth].id) : undefined
                if (!call) return
                const all = count + (keptCells.get(call.id) ?? 0)
                if (all > call.cellCount) call.cellCount = all
            }
            for (const scope of scopes) {
                if (scope.type !== 'block' || depth < 0) {
                    keep()
                    depth++
                    count = 0
                }
                count += countCells(scope, heap)
                // An object a variable of a call links to is one the call uses. The main program
                // has all the objects beside it anyway.
                const user = depth > 0 && frames[depth] ? calls.get(frames[depth].id) : undefined
                if (user) for (const ref of findLinks(scope)) (user.objects ??= new Set<number>()).add(ref)
            }
            keep()
        }

        // The objects at their fullest. Only the objects this step made or changed are counted again.
        if (!before || heap !== before.memorySnapshot.heap) {
            const changed = before ? listHeapChanges(heap, before.memorySnapshot.heap) : null
            if (!changed) shelf = { objects: 0, rows: 0, rowsOf: new Map(), sizes: [] }
            for (const ref of changed ?? Object.keys(heap).map(Number)) {
                const objectRows = countObjectRows(heap[ref], heap)
                const counted = shelf.rowsOf.get(ref) ?? 0
                if (objectRows === counted) continue
                if (objectRows > 0 && !births.has(ref)) births.set(ref, step.index)
                shelf.rowsOf.set(ref, objectRows)
                shelf.objects += Number(objectRows > 0) - Number(counted > 0)
                shelf.rows += objectRows - counted
                // how many objects have each number of rows (an object draws 21 rows at most)
                shelf.sizes[counted] = (shelf.sizes[counted] ?? 0) - 1
                shelf.sizes[objectRows] = (shelf.sizes[objectRows] ?? 0) + 1
            }
            let { objects, rows } = shelf
            // A column that would be too tall is not drawn whole (pickObjects): it gets the
            // room its steps take at most, with the cards that count the objects left out.
            const isCut = rows + objects * OBJECT_HEAD > MAX_SHELF_ROWS
            if (isCut) {
                // the rows of its two tallest objects
                let tallest = 0
                let second = 0
                for (let size = shelf.sizes.length - 1; size > 0 && second === 0; size--) {
                    const count = shelf.sizes[size] ?? 0
                    if (count > 0 && tallest === 0) tallest = size
                    if (count > 1 || (count > 0 && size < tallest)) second = size
                }
                rows = getCutRows(tallest + second)
                objects = 1 + CUT_GAPS
            }
            const last = shelfLoads[shelfLoads.length - 1]
            if (last && last.objects === objects && !last.isCut === !isCut) last.rows = Math.max(last.rows, rows)
            else if (objects > 0) shelfLoads.push(isCut ? { objects, rows, isCut } : { objects, rows })
        }
    }
    seen = null
    // What is still open or paused at the end ran until the last step.
    for (const frame of [...reading.frames, ...reading.paused.values()]) {
        const call = calls.get(frame.id)
        if (!call) continue
        call.lastStep = steps.length - 1
        call.result = frame.resultShown
    }

    // The most scrolls there are at once is right after one is made. A run that makes very many is
    // not looked at whole: it gets the room of its longest ones.
    const scrollLoads: ScrollItem[][] = []
    const madeSteps = [...new Set(functions.map(item => item.madeAt))]
    const collectAt = (index: number, refs: number[]) => collectScrolls(steps[index], { marks, refs, members, gone: index > 0 ? looseAt(index - 1) : new Set(), linked: new Set(), active: new Set() })
    for (const index of madeSteps.slice(0, MAX_LOOKS)) scrollLoads.push(collectAt(index, functions.filter(item => item.madeAt <= index).map(item => item.ref)))
    if (madeSteps.length > MAX_LOOKS) {
        const linesOf = ({ range }: ScrollItem) => code.slice(...range).split('\n').length
        const all = functions.flatMap(({ ref, madeAt }) => collectScrolls(steps[madeAt], { marks, refs: [ref], members, gone: new Set(), linked: new Set(), active: new Set() }))
        scrollLoads.push(all.sort((a, b) => linesOf(b) - linesOf(a)).slice(0, MAX_SCROLLS))
    }

    let crowd: Crowd | null = null
    const getCrowd = () => {
        if (crowd) return crowd
        // the new array of a map or a filter shows from its first call on
        for (const [start, ref] of built) if (births.has(ref)) births.set(ref, start)
        crowd = countCrowd([...births].map(([ref, step]) => ({ ref, step })), steps.length, looseAt, FEW_OBJECTS)
        return crowd
    }

    /* The view of one step, with the words of one level */

    const makeViewer = (wordLevel: Level) => {
        const views = createKeeper<StepView>(KEPT_VIEWS)
        const lasts = createKeeper<Layer>(KEPT_CALLS)
        // Where the last view left off: the reading before the step `index`. The view of the next
        // step is one step away from it.
        let cursor: { index: number, reading: Reading } | null = null

        const findKey = (index: number) => {
            let low = 0
            let high = keys.length - 1
            while (low < high) {
                const middle = Math.ceil((low + high) / 2)
                if (keys[middle].index <= index) low = middle
                else high = middle - 1
            }
            return keys[low]
        }

        // The reading before the step `index`: from the nearest key before it, read on to there.
        const readUpTo = (index: number, from: { index: number, reading: Reading }) => {
            for (let position = from.index; position < index; position++) read(from.reading, steps[position], steps[position - 1], false)
            return from.reading
        }

        const at = (index: number): StepView | undefined => {
            if (!Number.isInteger(index) || index < 0 || index >= steps.length) return undefined
            const kept = views.get(index)
            if (kept) return kept
            const key = findKey(index)
            const start = cursor && cursor.index <= index && cursor.index >= key.index ? cursor : { index: key.index, reading: copyReading(key.reading) }
            const state = readUpTo(index, start)
            const note = read(state, steps[index], steps[index - 1], true)
            const view = toView(state, steps[index], note)
            cursor = { index: index + 1, reading: state }
            views.set(index, view)
            return view
        }

        const lastOf = (id: number): Layer | undefined => {
            const call = calls.get(id)
            if (!call) return undefined
            const kept = lasts.get(id)
            if (kept) return kept
            const step = steps[call.lastStep]
            const key = findKey(call.lastStep)
            const state = readUpTo(call.lastStep, { index: key.index, reading: copyReading(key.reading) })
            const note = read(state, step, steps[call.lastStep - 1], false)
            const depth = state.frames.findIndex(frame => frame.id === id)
            if (depth < 0) {
                // A call that was still paused when the run ended.
                for (const [pauseId, frame] of state.paused) {
                    if (frame.id !== id) continue
                    const layer = toPausedLayer(pauseId, frame, step, getReadScope(step))
                    lasts.set(id, layer)
                    return layer
                }
                return undefined
            }
            const isTop = depth === state.frames.length - 1
            const layer = toLayer(state.frames[depth], depth, isTop, step, groupScopesByLayer(step.memorySnapshot.scopes), getReadScope(step), isTop ? note.focusOverride : null)
            lasts.set(id, layer)
            return layer
        }

        // The steps that may have given a variable of this name a value are found in the engine's
        // steps, newest first. Only those are looked at as views, to see whose variable it was.
        const historyOf = (callId: number, name: string, upTo: number, limit = HISTORY_LIMIT) => {
            const call = calls.get(callId)
            if (!call) return { changes: [], earlier: 0 }
            const found: number[] = []
            for (let index = Math.min(upTo, steps.length - 1); index >= call.firstStep && found.length < HISTORY_SEARCH; index--) {
                const change = steps[index].memoryChange
                const isWrite = change.type === 'write_variable' && change.variableName === name
                const isSetup = (change.type === 'declaration' || change.type === 'push_scope') && !!change.declarations?.some(declaration => declaration.variableName === name)
                if (isWrite || isSetup) found.push(index)
            }
            const changes: ValueChange[] = []
            for (const index of found.reverse()) {
                const view = at(index)
                const cells = view && (view.layers.find(layer => layer.id === callId) ?? view.paused.get(callId))?.memory
                const cell = (cells ?? view?.kept.get(callId)?.cells)?.find(item => item.name === name && item.changed && item.type !== 'empty')
                if (!cell || cell.type === 'empty') continue
                const node = steps[index].node as RangedNode
                const isSetup = steps[index].memoryChange.type === 'declaration' || steps[index].memoryChange.type === 'push_scope'
                changes.push({
                    index,
                    value: { text: cell.value, type: cell.type, ...(cell.ref !== undefined ? { ref: cell.ref } : null), ...(cell.mark ? { mark: cell.mark } : null), ...(cell.keeps !== undefined ? { keeps: cell.keeps } : null) },
                    ...(isSetup && node.type === 'Program' ? null : { line: code.slice(0, node.range[0]).split('\n').length }),
                })
            }
            return { changes: changes.slice(-limit), earlier: Math.max(0, changes.length - limit) }
        }

        return {
            at: (index: number) => withLevel(wordLevel, () => at(index)),
            lastOf: (id: number) => withLevel(wordLevel, () => lastOf(id)),
            historyOf: (callId: number, name: string, upTo: number, limit?: number) => withLevel(wordLevel, () => historyOf(callId, name, upTo, limit)),
        }
    }

    const inLevel = (wordLevel: Level): StepViews => ({ length: steps.length, tree, types, maxScopeIndex, usesQueues, shelfLoads, getCrowd, scrollLoads, widestCell, level: wordLevel, ...makeViewer(wordLevel), inLevel })
    return inLevel(level)
})

// A run with no steps.
export const NO_STEP_VIEWS = createStepViews([], '')

// The view of every step, all at once. For short programs: a long one takes its views one at a
// time from createStepViews.
export const buildStepViews = (steps: ExecStep[], code: string, level: Level = 'beginner'): StepView[] => {
    const views = createStepViews(steps, code, level)
    return steps.map((_, index) => views.at(index) as StepView)
}
