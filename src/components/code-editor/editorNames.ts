// The names the editor offers while someone types: the ones this simulator has, and no others.
//
// The editor knows JavaScript's own names by itself (Math, JSON, the methods of lists and of
// text). By default it also offers everything a web page has: document, window, fetch and
// hundreds more. The simulator runs code without a page, so those names would end in
// "is not defined". EDITOR_LIBS leaves them out, and HOST_NAMES adds back the few names from
// outside JavaScript that the simulator does have.

// The sets of names the editor loads: JavaScript itself, without the web page.
export const EDITOR_LIBS = ['esnext']

type Name = {
    name: string
    // what goes between the brackets and what comes back, in the words of TypeScript
    takes: string
    gives: string
    // one plain sentence, shown beside the name in the list
    note: string
}

export const CONSOLE_METHODS: Name[] = [
    { name: 'log', takes: '...values: any[]', gives: 'void', note: 'Prints the values.' },
    { name: 'info', takes: '...values: any[]', gives: 'void', note: 'Prints the values as a note.' },
    { name: 'warn', takes: '...values: any[]', gives: 'void', note: 'Prints the values as a warning.' },
    { name: 'error', takes: '...values: any[]', gives: 'void', note: 'Prints the values as an error. The program goes on.' },
    { name: 'debug', takes: '...values: any[]', gives: 'void', note: 'Prints the values, like console.log.' },
    { name: 'dir', takes: 'value?: any', gives: 'void', note: 'Prints a value with everything inside it.' },
    { name: 'table', takes: 'rows?: any', gives: 'void', note: 'Prints a list or an object as a table.' },
    { name: 'group', takes: '...values: any[]', gives: 'void', note: 'Starts a group: what is printed next is moved in.' },
    { name: 'groupCollapsed', takes: '...values: any[]', gives: 'void', note: 'Starts a group, like console.group.' },
    { name: 'groupEnd', takes: '', gives: 'void', note: 'Ends the group that console.group started.' },
    { name: 'count', takes: 'label?: string', gives: 'void', note: 'Prints how many times it was called with this label.' },
    { name: 'countReset', takes: 'label?: string', gives: 'void', note: 'Sets the count of this label back to zero.' },
    { name: 'assert', takes: 'check?: any, ...values: any[]', gives: 'void', note: 'Prints the values only when the check is false.' },
    { name: 'time', takes: 'label?: string', gives: 'void', note: 'Starts a stopwatch with this label.' },
    { name: 'timeEnd', takes: 'label?: string', gives: 'void', note: 'Stops the stopwatch and prints its time.' },
    { name: 'timeLog', takes: 'label?: string, ...values: any[]', gives: 'void', note: 'Prints the time of the stopwatch, which keeps running.' },
    { name: 'clear', takes: '', gives: 'void', note: 'Clears what was printed.' },
]

// prompt and confirm run too, but here they always answer "Cancel", so the editor does not
// offer them.
export const HOST_FUNCTIONS: Name[] = [
    { name: 'alert', takes: 'message?: any', gives: 'void', note: 'Prints a message. In a browser it shows a box on top of the page.' },
    { name: 'setTimeout', takes: 'callback: Function, milliseconds?: number', gives: 'number', note: 'Calls the function once, later: after this many milliseconds.' },
    { name: 'setInterval', takes: 'callback: Function, milliseconds?: number', gives: 'number', note: 'Calls the function again and again, with this many milliseconds between the calls.' },
    { name: 'clearTimeout', takes: 'timer?: number', gives: 'void', note: 'Stops a timer that setTimeout started.' },
    { name: 'clearInterval', takes: 'timer?: number', gives: 'void', note: 'Stops a timer that setInterval started.' },
    { name: 'queueMicrotask', takes: 'callback: Function', gives: 'void', note: 'Calls the function right after the code that is running now.' },
    { name: 'structuredClone', takes: 'value: T', gives: 'T', note: 'Makes a full copy of a value, with everything inside it.' },
]

const sign = ({ name, takes, gives }: Name) => `${name}${gives === 'T' ? '<T>' : ''}(${takes}): ${gives}`

// The same names in the form the editor reads.
export const HOST_NAMES = [
    'declare const console: {',
    ...CONSOLE_METHODS.map(method => `    /** ${method.note} */ ${sign(method)}`),
    '}',
    ...HOST_FUNCTIONS.map(fn => `/** ${fn.note} */ declare function ${sign(fn)}`),
].join('\n')
