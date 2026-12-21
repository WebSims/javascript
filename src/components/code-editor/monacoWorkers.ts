import EditorWorker from 'monaco-editor/editor/editor.worker?worker'
import JavaScriptWorker from 'monaco-editor/language/typescript/ts.worker?worker'

// Monaco asks here for its workers. The editor only ever holds JavaScript: one worker knows the
// language, the other does the plain work on text.
self.MonacoEnvironment = {
    getWorker: (_workerId: string, label: string) => (label === 'javascript' || label === 'typescript' ? new JavaScriptWorker() : new EditorWorker()),
}
