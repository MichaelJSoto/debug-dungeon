/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.3
 * Intent: The editor the typed screen shows: CodeMirror in the game, with the plain text box standing in while it loads.
 * Decision: CodeMirror is loaded with React.lazy so it never slows the first screen, and the plain box with the same label is the fallback, so a slow load never blocks typing. The editor that leaves writes down its focus and cursor, and the one that arrives takes them up, so typing carries on through the swap. The app can ask for the plain box outright (the screen tests do), through EditorKindContext. If CodeMirror fails to load, the plain box stays for good and the app asks whether a newer version is online. Version 1.3 (stage 5): a failed CodeMirror download is marked as a failed load, so only that asks for the update check; if CodeMirror's own code breaks, the plain box takes its place the same way, so typing still works, and the error goes to the console instead.
 */
import { Suspense, createContext, lazy, useContext, useRef } from 'react'
import { useUpdateCheck } from '../../app/useUpdateCheck.ts'
import { LoadBoundary, loadFailed } from '../../ui/LoadBoundary.tsx'
import { PlainEditor } from './PlainEditor.tsx'
import type { CursorNote, EditorProps } from './editorTypes.ts'

/** Which editor the app uses: CodeMirror, or the plain text box everywhere. */
export type EditorKind = 'codemirror' | 'plain'

/** Lets the app pick the editor; the game uses CodeMirror. */
export const EditorKindContext = createContext<EditorKind>('codemirror')

const CodeMirrorEditor = lazy(() => import('./CodeMirrorEditor.tsx').catch(loadFailed))

// Renders the chosen editor, with the plain box while CodeMirror loads and in its place if it fails.
export function CodeEditor(props: EditorProps) {
  const kind = useContext(EditorKindContext)
  const cursorNote = useRef<CursorNote | null>(null)
  const { check } = useUpdateCheck()
  const plain = <PlainEditor {...props} cursorNote={cursorNote} />
  if (kind === 'plain') return plain
  return (
    <LoadBoundary fallback={plain} crashed={plain} onError={check}>
      <Suspense fallback={plain}>
        <CodeMirrorEditor {...props} cursorNote={cursorNote} />
      </Suspense>
    </LoadBoundary>
  )
}
