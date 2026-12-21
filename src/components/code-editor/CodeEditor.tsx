import { useSimulatorStore } from '@/hooks/useSimulatorStore'
import { BeforeMount, Editor, OnMount } from '@monaco-editor/react'
import { Suspense, lazy, useEffect, useRef, useState, forwardRef, useImperativeHandle } from 'react'
import type { editor as MonacoEditor, IDisposable, Uri as MonacoUri } from 'monaco-editor'
import type * as MonacoType from 'monaco-editor'
import { Tabs, TabsContent, TabsList, TabsTrigger } from 'radix-ui/tabs'
import { cn } from '@/lib/utils'
import { useNavigate } from 'react-router'
import { useModeToggle } from '@/hooks/useModeToggle'
import { keepEarlierFiles, saveFiles } from '@/lib/storage'
import { useCodeAddress } from '@/hooks/useCodeAddress'
import { onEditorJump, takeEditorJump } from '@/lib/editorJump'
import EditorLink from './EditorLink'
import EditorMistake from './EditorMistake'
import EditorLeave, { EDITOR_LABEL } from './EditorLeave'
import CodeOrigin from './CodeOrigin'
import { loadMonaco } from './monacoLoader'
import { EDITOR_LIBS, HOST_NAMES } from './editorNames'
import { Spinner } from '@/components/ui/spinner'

// The editor shows once Monaco is there.
const LoadedEditor = lazy(async () => {
    await loadMonaco()
    return { default: Editor }
})

const MODEL_PATH = "file:///main-editor-content.js"

// The same colors as the parts on the right: numbers, text and true/false match their value tokens.
// The caret goes to a place that was asked for, like the line of a mistake.
const goToPlace = (editor: MonacoEditor.IStandaloneCodeEditor) => {
    const jump = takeEditorJump()
    if (!jump) return
    editor.setPosition({ lineNumber: jump.line, column: jump.column })
    editor.revealLineInCenterIfOutsideViewport(jump.line)
    editor.focus()
}

const handleEditorWillMount: BeforeMount = (monaco) => {
    // Mistakes are marked by EditorMistake, in plain words and at the place the engine's own
    // reader of the code gives. Monaco's checks would mark them a second time, in other words.
    monaco.typescript?.javascriptDefaults.setDiagnosticsOptions({ noSyntaxValidation: true, noSemanticValidation: true, noSuggestionDiagnostics: true })

    // The list that opens while typing offers the names the simulator has (see editorNames.ts).
    const javascript = monaco.typescript?.javascriptDefaults
    javascript?.setCompilerOptions({ ...javascript.getCompilerOptions(), lib: EDITOR_LIBS })
    javascript?.addExtraLib(HOST_NAMES, 'file:///simulator-names.d.ts')

    monaco.editor.defineTheme('websims', {
        base: 'vs',
        inherit: true,
        rules: [
            { token: 'keyword', foreground: '4338ca' },
            { token: 'number', foreground: '0369a1' },
            { token: 'string', foreground: 'be123c' },
            { token: 'regexp', foreground: 'be123c' },
            { token: 'comment', foreground: '64748b', fontStyle: 'italic' },
            { token: 'identifier', foreground: '1e293b' },
            { token: 'type.identifier', foreground: '1e293b' },
            { token: 'delimiter', foreground: '64748b' },
        ],
        colors: {
            'editor.background': '#ffffff',
            'editor.lineHighlightBackground': '#f8fafc',
            'editor.lineHighlightBorder': '#00000000',
            'editorLineNumber.foreground': '#64748b',
            'editorLineNumber.activeForeground': '#0f172a',
            'editorLineNumber.dimmedForeground': '#64748b',
            'editorIndentGuide.background1': '#f1f5f9',
            'editorIndentGuide.activeBackground1': '#e2e8f0',
            'editorBracketMatch.background': '#e0f2fe',
            'editorBracketMatch.border': '#00000000',
            'editor.inactiveSelectionBackground': '#e2e8f0',
            // brackets keep one quiet color instead of a color per nesting level
            ...Object.fromEntries([1, 2, 3, 4, 5, 6].map(level => [`editorBracketHighlight.foreground${level}`, '#64748b'])),
        },
    })
}

const EDITOR_OPTIONS: MonacoEditor.IStandaloneEditorConstructionOptions = {
    automaticLayout: true,
    ariaLabel: EDITOR_LABEL,
    fontFamily: '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
    fontSize: 14,
    lineHeight: 22,
    fontLigatures: false,
    tabSize: 2,
    padding: { top: 12, bottom: 12 },
    minimap: { enabled: false },
    scrollBeyondLastLine: false,
    overviewRulerLanes: 0,
    overviewRulerBorder: false,
    hideCursorInOverviewRuler: true,
    bracketPairColorization: { enabled: false },
    guides: { indentation: true, bracketPairs: false },
    renderLineHighlight: 'line',
    folding: false,
    glyphMargin: false,
    lineNumbersMinChars: 3,
    stickyScroll: { enabled: false },
    scrollbar: { verticalScrollbarSize: 8, horizontalScrollbarSize: 8, useShadows: false },
    // the list of names and its note may reach over the edge of the editor, into the parts
    fixedOverflowWidgets: true,
}

interface InternalMonacoModel extends MonacoEditor.ITextModel {
    _commandManager?: {
        _undoRedoService?: {
            createSnapshot: (uri: MonacoUri) => unknown
            restoreSnapshot: (snapshot: unknown) => boolean
        }
    }
}

const EditorLoading = () => (
    <div role='status' className='flex h-full items-center justify-center gap-2 text-sm text-slate-500'>
        <Spinner />
        Loading the editor…
    </div>
)

export interface CodeEditorRef {
    focus: () => void
}

const CodeEditor = forwardRef<CodeEditorRef>((_props, ref) => {
    const { files, updateFileContent, activeFile, changeCurrentFile, settings } = useSimulatorStore()
    const fileContent = files[activeFile]
    const navigate = useNavigate()
    const { isOwn, ownPath } = useCodeAddress()
    const { toggleMode } = useModeToggle()

    const editorRef = useRef<MonacoEditor.IStandaloneCodeEditor | null>(null)
    const monacoRef = useRef<typeof MonacoType | null>(null)
    const modelSnapshotRef = useRef<unknown>(null)
    const disposablesRef = useRef<IDisposable[]>([])
    const [isEditorReady, setIsEditorReady] = useState(false)
    // Texts the editor reported that the store has not shown back yet, oldest first.
    const reportedRef = useRef<string[]>([])
    // true while a text from outside, like another example, is put into the editor
    const isLoadingTextRef = useRef(false)
    // the mounted editor, for the link to the parts and the cheat sheet
    const [mounted, setMounted] = useState<{ editor: MonacoEditor.IStandaloneCodeEditor, monaco: typeof MonacoType } | null>(null)

    useImperativeHandle(ref, () => ({
        focus: () => {
            if (editorRef.current) {
                editorRef.current.focus()
            }
        }
    }))

    // true once a change to this example or shared program made it the learner's own code
    const hasAdoptedRef = useRef(false)
    // for the editor's own save action, which is set up once
    const isOwnRef = useRef(isOwn)
    useEffect(() => {
        hasAdoptedRef.current = false
        isOwnRef.current = isOwn
    }, [isOwn])

    // A place asked for while the editor is open, like from the parts beside it.
    useEffect(() => onEditorJump(() => {
        if (editorRef.current) goToPlace(editorRef.current)
    }), [])

    // The editor's actions are set up once: they run the newest toggle, with the address of now.
    const toggleModeRef = useRef(toggleMode)
    useEffect(() => { toggleModeRef.current = toggleMode })

    // Add refs for files and activeFile to avoid stale closure in Monaco actions
    const filesRef = useRef(files)
    const activeFileRef = useRef(activeFile)
    useEffect(() => { filesRef.current = files }, [files])
    useEffect(() => { activeFileRef.current = activeFile }, [activeFile])

    const saveModelSnapshot = () => {
        if (editorRef.current) {
            const model = editorRef.current.getModel() as InternalMonacoModel | null
            if (model && model.uri.toString() === MODEL_PATH) {
                const undoRedoService = model._commandManager?._undoRedoService
                if (undoRedoService && typeof undoRedoService.createSnapshot === 'function') {
                    const snapshot = undoRedoService.createSnapshot(model.uri)
                    if (snapshot) {
                        modelSnapshotRef.current = snapshot
                    }
                }
            }
        }
    }

    const restoreModelSnapshot = () => {
        if (editorRef.current && modelSnapshotRef.current) {
            const model = editorRef.current.getModel() as InternalMonacoModel | null
            if (model && model.uri.toString() === MODEL_PATH) {
                const undoRedoService = model._commandManager?._undoRedoService
                if (undoRedoService && typeof undoRedoService.restoreSnapshot === 'function') {
                    const success = undoRedoService.restoreSnapshot(modelSnapshotRef.current)
                    if (success === false) {
                        modelSnapshotRef.current = null
                    }
                }
            }
        }
    }

    const handleEditorDidMount: OnMount = (editor, monaco) => {
        editorRef.current = editor
        monacoRef.current = monaco
        setIsEditorReady(true)
        setMounted({ editor, monaco })

        // Monaco measures the font once; measure again when the code font has loaded.
        document.fonts?.ready.then(() => monaco.editor.remeasureFonts())

        restoreModelSnapshot()

        // The run view asked for a place before the editor opened.
        goToPlace(editor)

        const model = editor.getModel()
        if (model) {
            disposablesRef.current.forEach(d => d.dispose())
            disposablesRef.current = []

            // Add select all action
            editor.addAction({
                id: 'selectAll',
                label: 'Select All',
                keybindings: [
                    monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyA,
                ],
                contextMenuGroupId: 'selection',
                contextMenuOrder: 2,
                run: (edt) => {
                    const currentModel = edt.getModel()
                    if (currentModel) {
                        edt.setSelection(currentModel.getFullModelRange())
                    }
                },
            })

            // Add save action
            editor.addAction({
                id: 'saveFile',
                label: 'Save File',
                keybindings: [
                    monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS,
                ],
                contextMenuGroupId: 'navigation',
                contextMenuOrder: 1.5,
                run: (edt) => {
                    const currentModel = edt.getModel()
                    if (currentModel) {
                        const newFiles = { ...filesRef.current, [activeFileRef.current]: currentModel.getValue() }
                        if (!isOwnRef.current) keepEarlierFiles(newFiles)
                        saveFiles(newFiles)
                    }
                },
            })

            // Add execution mode toggle action
            editor.addAction({
                id: 'toggleExecutionMode',
                label: 'Change to Execution Mode',
                keybindings: [
                    monaco.KeyMod.CtrlCmd | monaco.KeyMod.Shift | monaco.KeyCode.KeyR,
                ],
                run: () => {
                    toggleModeRef.current()
                },
            })

            // Ctrl or Cmd with Enter runs the code, as in most code playgrounds. Without this
            // the editor would add a line.
            editor.addAction({
                id: 'runCode',
                label: 'Run the Code',
                keybindings: [
                    monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter,
                ],
                contextMenuGroupId: 'navigation',
                contextMenuOrder: 1,
                run: () => {
                    toggleModeRef.current()
                },
            })
        }
    }

    const handleEditorChange = (value: string | undefined) => {
        if (isLoadingTextRef.current) return
        reportedRef.current.push(value || '')
        if (settings.autoSave) {
            const newFiles = { ...files, [activeFile]: value || '' }
            // The first change to an example or a shared program puts it in the place of the
            // learner's own code: that code is set aside, once.
            if (!isOwn && !hasAdoptedRef.current) {
                hasAdoptedRef.current = true
                keepEarlierFiles(newFiles)
            }
            saveFiles(newFiles)
        }
        updateFileContent(activeFile, value || '')

        // An example or a shared program that was changed is the learner's own code from here on
        if (!isOwn) navigate(ownPath, { replace: true })
    }

    useEffect(() => {
        if (isEditorReady && editorRef.current) {
            const model = editorRef.current.getModel()
            if (model && model.getValue() !== fileContent) {
                modelSnapshotRef.current = null
            }
        }
    }, [fileContent, isEditorReady])

    // The editor owns its text while the learner types. The store answers each change a moment
    // later; putting that answer back into the editor would wipe what was typed in between.
    // Only a text the editor never reported, like another example, is put into it.
    useEffect(() => {
        const editor = editorRef.current
        const model = editor?.getModel()
        if (!isEditorReady || !editor || !model) return
        const text = fileContent ?? ''
        const reported = reportedRef.current
        const echo = reported.lastIndexOf(text)
        if (echo !== -1) {
            reported.splice(0, echo + 1)
            return
        }
        reported.length = 0
        if (model.getValue() === text) return
        isLoadingTextRef.current = true
        editor.executeEdits('', [{ range: model.getFullModelRange(), text, forceMoveMarkers: true }])
        editor.pushUndoStop()
        isLoadingTextRef.current = false
    }, [fileContent, isEditorReady])

    useEffect(() => {
        return () => {
            saveModelSnapshot()

            disposablesRef.current.forEach(d => d.dispose())
            disposablesRef.current = []
            setIsEditorReady(false)
        }
    }, [])

    return (
        <Tabs className="flex flex-col h-full" value={activeFile}>
            <div className='flex h-9 flex-none items-center border-b border-slate-100 bg-slate-50'>
                <TabsList className='flex h-full flex-none'>
                    {Object.keys(files).map((file) => (
                        <TabsTrigger
                            className={cn(
                                'flex h-full items-center gap-2 border-r border-slate-100 px-4 text-sm transition-colors',
                                activeFile === file ? 'bg-white font-medium text-slate-900' : 'text-slate-500 hover:text-slate-900',
                            )}
                            key={file}
                            value={file}
                            onClick={() => changeCurrentFile(file)}
                        >
                            <span aria-hidden='true' className='rounded-[3px] bg-yellow-300 px-1 text-[9px] font-bold leading-4 text-slate-900'>JS</span>
                            {file.split('/')[0] === 'src' ? file.split('/')[1] : file.split('/')[0] + '.js'}
                            {isOwn && (
                                <span aria-hidden='true' className="inline-block h-1.5 w-1.5 rounded-full bg-sky-500" />
                            )}
                        </TabsTrigger>
                    ))}
                </TabsList>
                <CodeOrigin />
            </div>
            <TabsContent value={activeFile} tabIndex={-1} className="relative min-h-0 grow">
                {mounted && <EditorLink editor={mounted.editor} monaco={mounted.monaco} />}
                {mounted && <EditorMistake editor={mounted.editor} monaco={mounted.monaco} />}
                {mounted && <EditorLeave editor={mounted.editor} monaco={mounted.monaco} />}
                <Suspense fallback={<EditorLoading />}>
                    <LoadedEditor
                        path={MODEL_PATH}
                        language="javascript"
                        defaultValue={fileContent}
                        onChange={handleEditorChange}
                        beforeMount={handleEditorWillMount}
                        onMount={handleEditorDidMount}
                        theme='websims'
                        options={EDITOR_OPTIONS}
                        loading={<EditorLoading />}
                    />
                </Suspense>
            </TabsContent>
        </Tabs>
    )
})

export default CodeEditor