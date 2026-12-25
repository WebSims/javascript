import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { parseCode } from '@/core'
import CodeView from '@/components/code-view/CodeView'
import { readPointing } from '@/components/code-view/pointing'

// The little of a page's element that `readPointing` asks for. The tests have no browser, so the
// drawn code is read from its markup.
type Item = {
    children: Item[]
    parentElement: Item | null
    dataset: Record<string, string>
    classList: { contains: (name: string) => boolean }
    // the text of the element, with the elements inside it in their places
    content: (string | Item)[]
}

const unescape = (text: string) =>
    text.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#x27;/g, '\'').replace(/&amp;/g, '&')

const toItem = (attributes: string, parentElement: Item | null): Item => {
    const dataset: Record<string, string> = {}
    for (const [, name, value] of attributes.matchAll(/data-([\w-]+)="([^"]*)"/g)) dataset[name] = value
    const names = attributes.match(/class="([^"]*)"/)?.[1].split(' ') ?? []
    return { children: [], parentElement, dataset, classList: { contains: name => names.includes(name) }, content: [] }
}

const draw = (code: string): Item => {
    const html = renderToStaticMarkup(<CodeView code={code} node={parseCode(code)} />)
    const page = toItem('', null)
    let current = page
    for (const [, closing, attributes, text] of html.matchAll(/<(\/?)\w+([^>]*)>|([^<]+)/g)) {
        if (text !== undefined) {
            current.content.push(unescape(text))
        } else if (closing) {
            current = current.parentElement ?? page
        } else {
            const item = toItem(attributes, current)
            current.children.push(item)
            current.content.push(item)
            current = item
        }
    }
    return page
}

const all = (item: Item): Item[] => [item, ...item.children.flatMap(all)]

const textOf = (item: Item, skipped: Item[] = []): string =>
    item.content.map(piece => (typeof piece === 'string' ? piece : skipped.includes(piece) ? '' : textOf(piece, skipped))).join('')

const squeeze = (text: string) => text.replace(/\s+/g, '')

// What stays sharp and what is highlighted with the mouse on the `nth` part of a type.
const pointAt = (code: string, type: string, nth = 0) => {
    const page = draw(code)
    const parts = all(page).filter(item => item.dataset.range !== undefined)
    const part = parts.filter(item => item.dataset.node === type)[nth]
    const { operands, blurred } = readPointing(part as unknown as HTMLElement, parts[0] as unknown as HTMLElement) as unknown as Record<string, Item[]>
    return { sharp: squeeze(textOf(page, blurred)), operands: operands.map(item => squeeze(textOf(item))) }
}

describe('pointing at a part of the code', () => {
    it('blurs both sides of the brackets and every other line', () => {
        expect(pointAt('let a = 1\nlet b = [1, 2][1]\nf(b)', 'MemberExpression')).toEqual({ sharp: '[]', operands: ['[1,2]', '1'] })
    })

    it.each([
        ['a.b', 'MemberExpression', '.', ['a', 'b']],
        ['a?.b', 'MemberExpression', '?.', ['a', 'b']],
        ['x = [1, 2]', 'ArrayExpression', '[,]', ['1', '2']],
        ['x = { a: 1, b }', 'ObjectExpression', '{,}', ['a:1', 'b']],
        ['a + b', 'BinaryExpression', '+', ['a', 'b']],
        ['a && b', 'LogicalExpression', '&&', ['a', 'b']],
        ['!a', 'UnaryExpression', '!', ['a']],
        ['typeof a', 'UnaryExpression', 'typeof', ['a']],
        ['i++', 'UpdateExpression', '++', ['i']],
        ['a += 2', 'AssignmentExpression', '+=', ['a', '2']],
        ['a ? b : c', 'ConditionalExpression', '?:', ['a', 'b', 'c']],
        ['fib(n - 1, 2)', 'CallExpression', '(,)', ['fib', 'n-1', '2']],
        ['new Box(1)', 'NewExpression', 'new()', ['Box', '1']],
        ['f(...list)', 'SpreadElement', '...', ['list']],
        ['x = `hi ${name}`', 'TemplateLiteral', '`${}`', ['hi', 'name']],
        ['x = `${a}, ${b}!`', 'TemplateLiteral', '`${}${}`', ['a', ',', 'b', '!']],
        ['x = a => a * 2', 'ArrowFunctionExpression', '=>', ['a', 'a*2']],
        ['let a = 1', 'VariableDeclaration', 'let', ['a=1']],
        ['let a = 1', 'VariableDeclarator', '=', ['a', '1']],
        ['throw a', 'ThrowStatement', 'throw', ['a']],
        ['if (a) { b() } else { c() }', 'IfStatement', 'if(){}else{}', ['a', 'b()', 'c()']],
        ['for (const a of b) { c() }', 'ForOfStatement', 'for(of){}', ['consta', 'b', 'c()']],
        ['while (a) { b() }', 'WhileStatement', 'while(){}', ['a', 'b()']],
        ['function f(a, b = 1) { return a }', 'FunctionDeclaration', 'function(,){}', ['f', 'a', 'b=1', 'returna']],
        ['switch (a) { case 1: b() }', 'SwitchCase', 'case:', ['1', 'b()']],
        ['class A extends B { go() {} }', 'ClassDeclaration', 'classextends{}', ['A', 'B', 'go(){}']],
        ['try { a() } catch (e) { b() }', 'CatchClause', 'catch(){}', ['e', 'b()']],
    ])('keeps only the signs of %s sharp', (code, type, sharp, operands) => {
        expect(pointAt(`before()\n${code}\nafter()`, type, code.startsWith('fib') ? 1 : 0)).toEqual({ sharp, operands })
    })

    it('keeps a name or a value sharp, which has no operands', () => {
        expect(pointAt('let a = 41 + b', 'Literal')).toEqual({ sharp: '41', operands: [] })
        expect(pointAt('let a = 41 + b', 'Identifier', 1)).toEqual({ sharp: 'b', operands: [] })
    })

    it('blurs parens that only hold an operand together, and comments', () => {
        expect(pointAt('x = (a + b)*(c /* why */ - d)', 'BinaryExpression').sharp).toBe('*')
        expect(pointAt('x = (a + b)*(c /* why */ - d)', 'BinaryExpression', 2).sharp).toBe('-')
        expect(pointAt('function f() {\n  // why\n  g() // how\n}', 'FunctionDeclaration').sharp).toBe('function(){}')
    })

    it('blurs the { } of the blocks around the part', () => {
        expect(pointAt('while (a) {\n  if (b) {\n    c = d + 1\n  }\n  e()\n}', 'BinaryExpression').sharp).toBe('+')
    })
})
