import './monacoWorkers'
import * as monaco from 'monaco-editor'

// Monaco, the editor, as part of the app. It is the biggest piece of code the playground uses,
// so nothing imports this file directly: monacoLoader.ts asks for it when the editor first shows.

// For looking at the editor from the browser's console, and for browser tests.
Object.assign(globalThis, { monaco })

export default monaco
