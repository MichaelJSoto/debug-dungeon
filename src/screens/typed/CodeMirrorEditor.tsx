/*
 * Programmer: Michael Soto
 * Date: 2026-12-15
 * Version: 1.0
 * Intent: The real Python editor for typed rounds: CodeMirror 6 with Python highlighting, line numbers and four-space indents.
 * Decision: Loaded on its own (React.lazy) so the first screen never waits on it. Tab indents, and CodeMirror's own Escape then Tab moves focus on, so keyboard users are never trapped. Highlight colors come from the page's theme variables, so the after hours and high contrast looks need no second style. The editor owns its text while it is open; a new value from outside (a new challenge or a code key) replaces the text only when it differs.
 */
import { useEffect, useRef } from 'react'
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands'
import { python } from '@codemirror/lang-python'
import { HighlightStyle, indentUnit, syntaxHighlighting } from '@codemirror/language'
import { Compartment, EditorState } from '@codemirror/state'
import { EditorView, keymap, lineNumbers } from '@codemirror/view'
import { tags } from '@lezer/highlight'
import { INDENT } from './editorTypes.ts'
import type { EditorProps } from './editorTypes.ts'

/** Ink-only highlighting: weight and style carry the meaning, so it never depends on color alone. */
const sketchHighlight = HighlightStyle.define([
  { tag: [tags.keyword, tags.controlKeyword, tags.definitionKeyword], fontWeight: '700', color: 'var(--ink)' },
  { tag: [tags.string, tags.number, tags.bool], color: 'var(--ink-soft)' },
  { tag: tags.comment, fontStyle: 'italic', color: 'var(--ink-soft)' },
  { tag: [tags.function(tags.variableName), tags.function(tags.definition(tags.variableName))], textDecoration: 'underline' },
])

// Returns the extensions that lock or unlock the editor.
function editableFor(disabled: boolean) {
  return [EditorView.editable.of(!disabled), EditorState.readOnly.of(disabled)]
}

// Renders CodeMirror into a box and keeps it in step with the screen's props.
export default function CodeMirrorEditor({ value, onChange, disabled, label, describedBy, editorRef }: EditorProps) {
  const host = useRef<HTMLDivElement>(null)
  const view = useRef<EditorView | null>(null)
  const lock = useRef(new Compartment())
  const changed = useRef(onChange)
  const first = useRef({ value, disabled, label, describedBy })

  // Keeps the latest change handler for the editor's update listener.
  useEffect(() => {
    changed.current = onChange
  }, [onChange])

  // Makes the editor once and removes it when the screen goes.
  useEffect(() => {
    const start = first.current
    const made = new EditorView({
      parent: host.current!,
      state: EditorState.create({
        doc: start.value,
        extensions: [
          lineNumbers(),
          history(),
          indentUnit.of(INDENT),
          EditorState.tabSize.of(4),
          python(),
          syntaxHighlighting(sketchHighlight),
          keymap.of([...defaultKeymap, ...historyKeymap, indentWithTab]),
          EditorView.lineWrapping,
          EditorView.contentAttributes.of({ 'aria-label': start.label, 'aria-describedby': start.describedBy, spellcheck: 'false', autocapitalize: 'off', autocorrect: 'off' }),
          lock.current.of(editableFor(start.disabled)),
          EditorView.updateListener.of((update) => {
            if (update.docChanged) changed.current(update.state.doc.toString())
          }),
        ],
      }),
    })
    view.current = made
    editorRef.current = {
      insert(text) {
        if (made.state.readOnly) return
        made.dispatch(made.state.replaceSelection(text))
        made.focus()
      },
    }
    return () => {
      made.destroy()
      view.current = null
    }
  }, [editorRef])

  // Replaces the text when the screen hands in different code.
  useEffect(() => {
    const current = view.current
    if (current === null || current.state.doc.toString() === value) return
    current.dispatch({ changes: { from: 0, to: current.state.doc.length, insert: value }, selection: { anchor: value.length } })
  }, [value])

  // Locks the editor while code runs.
  useEffect(() => {
    view.current?.dispatch({ effects: lock.current.reconfigure(editableFor(disabled)) })
  }, [disabled])

  return <div ref={host} className="code-mirror" data-locked={disabled || undefined} />
}
