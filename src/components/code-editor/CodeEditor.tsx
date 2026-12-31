import { useSimulatorStore } from '@/hooks/useSimulatorStore'
import { Suspense, lazy, startTransition, useCallback, useEffect, useRef } from 'react'
import { Tabs, TabsContent, TabsList, TabsTrigger } from 'radix-ui/tabs'
import { cn } from '@/lib/utils'
import { useNavigate } from 'react-router'
import { useModeToggle } from '@/hooks/useModeToggle'
import { keepEarlierFiles, saveFiles } from '@/lib/storage'
import { useCodeAddress } from '@/hooks/useCodeAddress'
import { onEditorJump, takeEditorJump } from '@/lib/editorJump'
import CodeOrigin from './CodeOrigin'
import type { EditorHandle } from './editorWords'
import { Spinner } from '@/components/ui/spinner'
import { CircleAlertIcon } from 'lucide-react'
import { useMistake } from './useMistake'
import StartChoices from '@/components/simulator/start/StartChoices'

// The editor is a download of its own: the page and the run view do not wait for it.
const EditorField = lazy(() => import('./EditorField'))

// The caret goes to a place that was asked for, like the line of a mistake.
const goToPlace = (editor: EditorHandle) => {
    const jump = takeEditorJump()
    if (jump) editor.goTo(jump)
}

const EditorLoading = () => (
    <div role='status' className='flex h-full items-center justify-center gap-2 text-sm text-slate-500'>
        <Spinner />
        Loading the editor…
    </div>
)

type CodeEditorProps = {
    // true while the starter program invites a first change
    hasInvite?: boolean
}

const CodeEditor = ({ hasInvite = false }: CodeEditorProps) => {
    const { files, updateFileContent, activeFile, changeCurrentFile, settings } = useSimulatorStore()
    const fileContent = files[activeFile]
    const navigate = useNavigate()
    const { isOwn, ownPath } = useCodeAddress()
    const { toggleMode } = useModeToggle()
    // The editor's row says that there is a mistake. A press goes to it, and its note opens there.
    const mistake = useMistake()

    const editorRef = useRef<EditorHandle | null>(null)
    // Texts the editor reported that the store has not shown back yet, oldest first.
    const reportedRef = useRef<string[]>([])

    // true once a change to this example or shared program made it the learner's own code
    const hasAdoptedRef = useRef(false)
    useEffect(() => {
        hasAdoptedRef.current = false
    }, [isOwn])

    // A place asked for while the editor is open, like the place of a mistake.
    useEffect(() => onEditorJump(() => {
        if (editorRef.current) goToPlace(editorRef.current)
    }), [])

    // The text of now, for an editor that opens after the text changed.
    const textRef = useRef(fileContent ?? '')
    useEffect(() => { textRef.current = fileContent ?? '' }, [fileContent])

    const handleReady = useCallback((editor: EditorHandle | null) => {
        editorRef.current = editor
        if (!editor) return
        if (editor.getText() !== textRef.current) editor.setText(textRef.current)
        // The run view asked for a place before the editor opened.
        goToPlace(editor)
    }, [])

    const handleText = (text: string) => {
        reportedRef.current.push(text)
        if (settings.autoSave) {
            const newFiles = { ...files, [activeFile]: text }
            // The first change to an example or a shared program puts it in the place of the
            // learner's own code: that code is set aside, once.
            if (!isOwn && !hasAdoptedRef.current) {
                hasAdoptedRef.current = true
                keepEarlierFiles(newFiles)
            }
            saveFiles(newFiles)
        }
        // The typed letter shows at once. Reading the code again can
        // take many times longer than a key on a phone, so that follows when there is time.
        startTransition(() => updateFileContent(activeFile, text))

        // An example or a shared program that was changed is the learner's own code from here on
        if (!isOwn) navigate(ownPath, { replace: true })
    }

    // Ctrl or Cmd with S keeps the code now, also when it is not kept after every change.
    const handleSave = () => {
        const editor = editorRef.current
        if (!editor) return
        const newFiles = { ...files, [activeFile]: editor.getText() }
        if (!isOwn) keepEarlierFiles(newFiles)
        saveFiles(newFiles)
    }

    // The editor owns its text while the learner types. The store answers each change a moment
    // later; putting that answer back into the editor would wipe what was typed in between.
    // Only a text the editor never reported, like another example, is put into it.
    useEffect(() => {
        const editor = editorRef.current
        if (!editor) return
        const text = fileContent ?? ''
        const reported = reportedRef.current
        const echo = reported.lastIndexOf(text)
        if (echo !== -1) {
            reported.splice(0, echo + 1)
            return
        }
        reported.length = 0
        if (editor.getText() !== text) editor.setText(text)
    }, [fileContent])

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
                <p role='status' className={cn('ml-auto flex h-full min-w-0', !mistake && 'sr-only')}>
                    {mistake && (
                        <button
                            type='button'
                            disabled={!mistake.place}
                            onClick={() => mistake.place && editorRef.current?.goTo(mistake.place)}
                            className='flex h-full min-w-0 items-center gap-1.5 bg-rose-50 px-3 text-xs font-medium text-rose-700 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-rose-600 animate-in fade-in duration-200 motion-reduce:animate-none'
                        >
                            <CircleAlertIcon aria-hidden='true' className='h-3.5 w-3.5 flex-none' />
                            <span className='flex-none'>{mistake.place ? `Mistake on line ${mistake.place.line}` : 'There is a mistake'}</span>
                            {/* on a phone the note at the mark has the words */}
                            <span className='hidden truncate font-normal lg:inline'>{mistake.message}</span>
                        </button>
                    )}
                </p>
                {!mistake && <CodeOrigin />}
            </div>
            <TabsContent value={activeFile} tabIndex={-1} className="relative min-h-0 grow">
                <Suspense fallback={<EditorLoading />}>
                    <EditorField
                        text={fileContent ?? ''}
                        hasInvite={hasInvite}
                        onText={handleText}
                        onRun={toggleMode}
                        onToggle={toggleMode}
                        onSave={handleSave}
                        onReady={handleReady}
                    />
                </Suspense>
                {(fileContent ?? '').trim() === '' && (
                    <div className='pointer-events-none absolute left-14 top-16 max-w-md pr-4 *:pointer-events-auto'>
                        <StartChoices />
                    </div>
                )}
            </TabsContent>
        </Tabs>
    )
}

export default CodeEditor
