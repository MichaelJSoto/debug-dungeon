/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.0
 * Intent: The editor the typed screen shows: CodeMirror in the game, with the plain text box standing in while it loads.
 * Decision: CodeMirror is loaded with React.lazy so it never slows the first screen, and the plain box with the same label is the fallback, so a slow load never blocks typing. The app can ask for the plain box outright (the screen tests do), through EditorKindContext.
 */
import { Suspense, createContext, lazy, useContext } from 'react'
import { PlainEditor } from './PlainEditor.tsx'
import type { EditorProps } from './editorTypes.ts'

/** Which editor the app uses: CodeMirror, or the plain text box everywhere. */
export type EditorKind = 'codemirror' | 'plain'

/** Lets the app pick the editor; the game uses CodeMirror. */
export const EditorKindContext = createContext<EditorKind>('codemirror')

const CodeMirrorEditor = lazy(() => import('./CodeMirrorEditor.tsx'))

// Renders the chosen editor, with the plain box while CodeMirror loads.
export function CodeEditor(props: EditorProps) {
  const kind = useContext(EditorKindContext)
  const plain = <PlainEditor {...props} />
  if (kind === 'plain') return plain
  return (
    <Suspense fallback={plain}>
      <CodeMirrorEditor {...props} />
    </Suspense>
  )
}
