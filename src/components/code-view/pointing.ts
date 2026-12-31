// What a part under the mouse does to the code around it. Its own signs and words, like the `+` of
// `a + b` or the [ ] of `list[0]`, stay sharp. The parts it works on, its operands, are blurred
// and highlighted. The rest of the program is blurred only.
export type Pointing = {
    operands: HTMLElement[]
    blurred: HTMLElement[]
}

const childrenOf = (element: Element) => Array.from(element.children) as HTMLElement[]

// A { } block is drawn without a box, so a filter or a highlight on it would not show. The parts
// inside it stand for it.
const hasBox = (element: HTMLElement) => !element.classList.contains('contents')

const blurAll = (element: HTMLElement): HTMLElement[] => (hasBox(element) ? [element] : childrenOf(element).flatMap(blurAll))

// Parts that are written with parens of their own, like `fib(4)` and `if (ok)`. In every other
// part a paren only holds an operand together, so it is blurred along with it.
export const WITH_PARENS = /^(Call|New|Import|Function|ArrowFunction|MethodDefinition|If|For|ForIn|ForOf|While|DoWhile|Switch|With|Catch)(Expression|Declaration|Statement|Clause)?$/

const readAsides = (gap: HTMLElement, hasParens: boolean) =>
    childrenOf(gap).filter(child => child.dataset.aside === 'comment' || (child.dataset.aside === 'paren' && !hasParens))

const readInside = (element: HTMLElement, hasParens: boolean, pointing: Pointing) => {
    for (const child of childrenOf(element)) {
        const { range, gap, body } = child.dataset
        // the text between the operands: the signs and words of the part itself, besides comments and loose parens
        if (gap !== undefined) {
            pointing.blurred.push(...readAsides(child, hasParens))
        } else if ((range !== undefined && hasBox(child)) || body !== undefined) {
            pointing.operands.push(child)
            pointing.blurred.push(child)
        } else {
            readInside(child, hasParens, pointing)
        }
    }
}

// Reads what to blur and what to highlight while the mouse is on `part`. `root` is the element
// that holds all the code.
export const readPointing = (part: HTMLElement, root: HTMLElement): Pointing => {
    const pointing: Pointing = { operands: [], blurred: [] }
    readInside(part, WITH_PARENS.test(part.dataset.node ?? ''), pointing)
    let current = part
    while (current !== root && current.parentElement) {
        for (const sibling of childrenOf(current.parentElement)) {
            if (sibling !== current) pointing.blurred.push(...blurAll(sibling))
        }
        current = current.parentElement
    }
    return pointing
}
