// How the editor is put together: its look, its keys and the list of names it offers.
// The editor is CodeMirror, which works with a touch keyboard as well as with a real one.
import { EditorState, Annotation, Prec, type Extension } from '@codemirror/state'
import { EditorView, drawSelection, highlightActiveLine, highlightActiveLineGutter, keymap, lineNumbers, placeholder, type Rect } from '@codemirror/view'
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands'
import { HighlightStyle, LanguageSupport, bracketMatching, indentOnInput, indentUnit, syntaxHighlighting } from '@codemirror/language'
import { javascriptLanguage, localCompletionSource, snippets } from '@codemirror/lang-javascript'
import { autocompletion, closeBrackets, closeBracketsKeymap, completeFromList, completionKeymap, ifNotIn } from '@codemirror/autocomplete'
import { search, searchKeymap } from '@codemirror/search'
import { tags } from '@lezer/highlight'
import { EDITOR_LABEL } from './editorWords'
import { NAME_SOURCES, NO_NAMES } from './editorNames'

// Marks a change the page made itself: another example put into the editor, a part picked
// beside it. The editor's listeners tell these from what the learner did.
export const byProgram = Annotation.define<boolean>()

// The quiet syntax colors that every place showing code shares (see lib/codeInk.ts). They live
// in index.css, so the editor and the code beside it can never drift apart.
const ink = (name: string) => `var(--color-code-${name})`
const colors = HighlightStyle.define([
    { tag: [tags.keyword, tags.definitionKeyword, tags.controlKeyword, tags.operatorKeyword, tags.modifier, tags.self], color: ink('keyword') },
    { tag: [tags.function(tags.variableName), tags.function(tags.propertyName)], color: ink('function') },
    { tag: [tags.number], color: ink('number') },
    { tag: [tags.bool, tags.null, tags.atom], color: ink('literal') },
    { tag: [tags.string, tags.special(tags.string), tags.regexp], color: ink('string') },
    { tag: [tags.lineComment, tags.blockComment], color: ink('comment'), fontStyle: 'italic' },
    { tag: [tags.punctuation, tags.bracket, tags.operator], color: ink('sign') },
])

const look = EditorView.theme({
    '&': { height: '100%', fontSize: 'inherit', color: '#1e293b', backgroundColor: '#ffffff' },
    '&.cm-focused': { outline: 'none' },
    '.cm-scroller': {
        fontFamily: '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
        fontVariantLigatures: 'none',
        lineHeight: '22px',
    },
    '.cm-content': { padding: '12px 0', caretColor: '#0f172a' },
    '.cm-line': { padding: '0 12px 0 4px' },
    '.cm-gutters': { backgroundColor: '#ffffff', color: '#64748b', border: 'none' },
    '.cm-lineNumbers .cm-gutterElement': { minWidth: '3ch', padding: '0 8px 0 12px' },
    '.cm-placeholder': { color: '#64748b' },
    '.cm-activeLine': { backgroundColor: '#f8fafc' },
    '.cm-activeLineGutter': { backgroundColor: '#f8fafc', color: '#0f172a' },
    '&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground': { backgroundColor: '#bfdbfe' },
    '&.cm-focused .cm-matchingBracket': { backgroundColor: '#e2e8f0', outline: '1px solid #94a3b8' },
    '.cm-tooltip': { border: '1px solid #e2e8f0', borderRadius: '8px', backgroundColor: '#ffffff', boxShadow: '0 4px 12px rgb(15 23 42 / 0.12)' },
    '.cm-tooltip.cm-tooltip-autocomplete > ul': { fontFamily: 'inherit', maxHeight: '14em', borderRadius: '8px' },
    // in em, so the rows grow with the bigger letters of a touch screen
    '.cm-tooltip.cm-tooltip-autocomplete > ul > li': { padding: '0.25em 0.6em', lineHeight: '1.6' },
    '.cm-tooltip-autocomplete ul li[aria-selected]': { backgroundColor: '#dbeafe', color: '#0f172a' },
    '.cm-completionDetail': { color: '#64748b', fontStyle: 'normal', marginLeft: '1em' },
    '.cm-tooltip.cm-completionInfo': { padding: '6px 10px', maxWidth: '18rem', margin: '0 4px', fontFamily: 'ui-sans-serif, system-ui, sans-serif', fontSize: '13px', lineHeight: '1.4', color: '#334155' },
    '.cm-panels': { backgroundColor: '#f8fafc', color: '#1e293b', fontFamily: 'ui-sans-serif, system-ui, sans-serif' },
    '.cm-panels.cm-panels-top': { borderBottom: '1px solid #e2e8f0' },
    '.cm-panel.cm-search': { padding: '8px 36px 8px 12px', fontSize: '13px' },
    '.cm-panel.cm-search label': { fontSize: '13px', display: 'inline-flex', alignItems: 'center', gap: '4px', margin: '0 8px 0 0' },
    // two ways to search that need words a beginner does not have yet
    '.cm-panel.cm-search label:has(input[name=re]), .cm-panel.cm-search label:has(input[name=word])': { display: 'none' },
    '.cm-textfield': { fontSize: '13px', padding: '4px 8px', border: '1px solid #cbd5e1', borderRadius: '6px', backgroundColor: '#ffffff' },
    '.cm-button': { fontSize: '13px', padding: '4px 10px', border: '1px solid #cbd5e1', borderRadius: '6px', backgroundImage: 'none', backgroundColor: '#ffffff', color: '#1e293b' },
    // 16 px on a touch screen: a phone zooms into a smaller field
    '@media (pointer: coarse)': { '.cm-textfield': { fontSize: '16px' } },
    '.cm-button:hover': { backgroundColor: '#f1f5f9' },
    '.cm-button:active': { backgroundImage: 'none', backgroundColor: '#e2e8f0' },
    '.cm-panel.cm-search [name=close]': { top: '6px', right: '8px', width: '24px', height: '24px', fontSize: '18px', color: '#475569', cursor: 'pointer' },
})

// The words of the search bar, in the app's own wording.
const words = EditorState.phrases.of({
    Find: 'Find in the code',
    Replace: 'Put in its place',
    next: 'Next',
    previous: 'Earlier',
    all: 'Select all',
    'match case': 'Capitals matter',
    replace: 'Replace',
    'replace all': 'Replace all',
    close: 'Close the search',
})

// Whole shapes to fill in, like a loop or a function. `import` is left out: the simulator runs
// one file.
const shapes = snippets.filter(shape => !shape.label.startsWith('import'))

// JavaScript, with a list of names made of: the shapes, the names the learner made, and the
// names the simulator has.
const language = new LanguageSupport(javascriptLanguage, [
    javascriptLanguage.data.of({ autocomplete: ifNotIn(NO_NAMES, completeFromList(shapes)) }),
    javascriptLanguage.data.of({ autocomplete: localCompletionSource }),
    ...NAME_SOURCES.map(source => javascriptLanguage.data.of({ autocomplete: source })),
])

// Where the note of a name goes: beside the list when there is room, else under the list or
// over it. The editor's own choice on a narrow screen is on top of the list's next rows.
const placeNote = (_view: EditorView, list: Rect, option: Rect, note: Rect, space: Rect) => {
    const width = note.right - note.left + 8
    const height = note.bottom - note.top
    const top = Math.max(space.top, Math.min(option.top, space.bottom - height)) - list.top
    if (space.right - list.right >= width) return { style: `top: ${top}px; left: 100%`, class: '' }
    if (list.left - space.left >= width) return { style: `top: ${top}px; right: 100%`, class: '' }
    const side = space.bottom - list.bottom >= height + 4 ? 'top' : 'bottom'
    return { style: `${side}: ${list.bottom - list.top + 4}px; left: 0; margin: 0; max-width: ${list.right - list.left}px`, class: '' }
}

type Keys = {
    // Ctrl or Cmd with Enter: run the code, as in most code playgrounds
    onRun: () => void
    // Ctrl or Cmd with Shift and R: the key the run view had first
    onToggle: () => void
    // Ctrl or Cmd with S: keep the code now, without the browser's own "save this page"
    onSave: () => void
}

export const getEditorSetup = ({ onRun, onToggle, onSave }: Keys): Extension[] => [
    lineNumbers(),
    highlightActiveLine(),
    highlightActiveLineGutter(),
    history(),
    drawSelection(),
    indentOnInput(),
    bracketMatching(),
    closeBrackets(),
    placeholder('Type JavaScript here'),
    search({ top: true }),
    language,
    autocompletion({ icons: false, positionInfo: placeNote }),
    syntaxHighlighting(colors),
    look,
    words,
    indentUnit.of('  '),
    EditorState.tabSize.of(2),
    EditorView.contentAttributes.of({ 'aria-label': EDITOR_LABEL }),
    Prec.high(keymap.of([
        { key: 'Mod-Enter', run: () => { onRun(); return true } },
        { key: 'Mod-Shift-r', run: () => { onToggle(); return true } },
        { key: 'Mod-s', run: () => { onSave(); return true } },
    ])),
    keymap.of([...closeBracketsKeymap, ...completionKeymap, ...searchKeymap, ...historyKeymap, ...defaultKeymap, indentWithTab]),
]
