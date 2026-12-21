import { useHotkeys } from 'react-hotkeys-hook'
import { keepEarlierFiles, saveFiles } from '@/lib/storage'

type UseSimulatorHotkeysProps = {
    files: Record<string, string>
    activeFile: string
    mode: string
    toggleMode: () => void
    // the address the code moves to when it is kept: null when it is there already
    ownPath: string | null
    navigate: (path: string, options?: { replace?: boolean }) => void
}

const useSimulatorHotkeys = ({ files, activeFile, mode, toggleMode, ownPath, navigate }: UseSimulatorHotkeysProps) => {
    useHotkeys(
        'mod+s',
        (event) => {
            event.preventDefault()
            if (files && Object.keys(files).length > 0) {
                // an example or a shared program that is kept takes the place of the own code
                if (ownPath) keepEarlierFiles(files)
                saveFiles(files)
                console.log('Files saved to localStorage!')
                window.dispatchEvent(new CustomEvent('filesaved', {
                    detail: { file: activeFile }
                }))
                if (ownPath) navigate(ownPath, { replace: true })
            }
        },
        { preventDefault: true },
        [files, activeFile, ownPath]
    )

    useHotkeys(
        'mod+shift+r',
        (event) => {
            event.preventDefault()
            if (mode !== 'RUN') {
                toggleMode()
            }
        },
        { preventDefault: true },
        [mode, toggleMode]
    )

    // The keys most code playgrounds run the code with. In the editor, the editor's own action
    // does the same (CodeEditor).
    useHotkeys(
        'mod+enter',
        (event) => {
            event.preventDefault()
            if (mode !== 'RUN') {
                toggleMode()
            }
        },
        { preventDefault: true },
        [mode, toggleMode]
    )

    useHotkeys(
        'mod+shift+e',
        (event) => {
            event.preventDefault()
            if (mode !== 'CODE') {
                toggleMode()
            }
        },
        { preventDefault: true },
        [mode, toggleMode]
    )
}

export default useSimulatorHotkeys 