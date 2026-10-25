import { EditorState, type Extension } from '@codemirror/state';
import {
  EditorView,
  keymap,
  lineNumbers,
  highlightActiveLine,
  highlightActiveLineGutter,
  drawSelection,
  placeholder as placeholderExt,
} from '@codemirror/view';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { python } from '@codemirror/lang-python';
import { bracketMatching, indentOnInput, syntaxHighlighting, HighlightStyle, indentUnit } from '@codemirror/language';
import { closeBrackets, closeBracketsKeymap } from '@codemirror/autocomplete';
import { tags as t } from '@lezer/highlight';

/** Resaltado ligado a los tokens --syn-* (se adapta solo al tema claro u oscuro). */
const atlasHighlight = HighlightStyle.define([
  { tag: [t.keyword, t.controlKeyword, t.operatorKeyword, t.definitionKeyword, t.moduleKeyword], color: 'var(--syn-keyword)' },
  { tag: [t.string, t.special(t.string), t.regexp], color: 'var(--syn-string)' },
  { tag: [t.number, t.bool, t.null, t.atom], color: 'var(--syn-number)' },
  { tag: [t.comment, t.lineComment, t.blockComment], color: 'var(--syn-comment)', fontStyle: 'italic' },
  { tag: [t.function(t.variableName), t.function(t.propertyName), t.definition(t.function(t.variableName))], color: 'var(--syn-function)' },
  { tag: [t.className, t.definition(t.className), t.typeName], color: 'var(--syn-type)' },
  { tag: [t.self, t.special(t.variableName)], color: 'var(--syn-variable)' },
  { tag: [t.operator, t.punctuation, t.bracket], color: 'var(--syn-operator)' },
  { tag: t.propertyName, color: 'var(--ink)' },
]);

const atlasTheme = EditorView.theme({
  '&': {
    fontSize: '0.82rem',
    backgroundColor: 'transparent',
    color: 'var(--ink)',
  },
  '.cm-content': {
    fontFamily: 'var(--font-mono)',
    padding: '0.85rem 0',
    caretColor: 'var(--accent)',
    lineHeight: '1.65',
  },
  '.cm-scroller': { fontFamily: 'var(--font-mono)', overflow: 'auto' },
  '&.cm-focused': { outline: 'none' },
  '.cm-gutters': {
    backgroundColor: 'transparent',
    border: 'none',
    color: 'var(--ink-muted)',
    paddingLeft: '0.35rem',
  },
  '.cm-lineNumbers .cm-gutterElement': { minWidth: '2.2ch', padding: '0 0.75rem 0 0.25rem', fontSize: '0.74rem' },
  '.cm-activeLine': { backgroundColor: 'var(--accent-softer)' },
  '.cm-activeLineGutter': { backgroundColor: 'transparent', color: 'var(--ink-2)' },
  '.cm-selectionBackground, &.cm-focused .cm-selectionBackground, ::selection': {
    backgroundColor: 'color-mix(in srgb, var(--viz-1) 22%, transparent) !important',
  },
  '.cm-cursor': { borderLeftColor: 'var(--accent)', borderLeftWidth: '2px' },
  '.cm-matchingBracket': { backgroundColor: 'var(--accent-soft)', outline: '1px solid var(--line-strong)' },
  '.cm-placeholder': { color: 'var(--ink-muted)' },
});

export interface EditorOptions {
  parent: HTMLElement;
  doc: string;
  readOnly?: boolean;
  placeholder?: string;
  onRun?: () => void;
  onChange?: (doc: string) => void;
}

export function createEditor(opts: EditorOptions): EditorView {
  const runKeys = opts.onRun
    ? [
        { key: 'Shift-Enter', run: () => (opts.onRun!(), true) },
        { key: 'Mod-Enter', run: () => (opts.onRun!(), true) },
      ]
    : [];
  const extensions: Extension[] = [
    lineNumbers(),
    highlightActiveLineGutter(),
    highlightActiveLine(),
    drawSelection(),
    history(),
    indentOnInput(),
    bracketMatching(),
    closeBrackets(),
    indentUnit.of('    '),
    python(),
    syntaxHighlighting(atlasHighlight),
    atlasTheme,
    keymap.of([...runKeys, ...closeBracketsKeymap, ...defaultKeymap, ...historyKeymap, indentWithTab]),
    EditorState.readOnly.of(!!opts.readOnly),
    EditorView.editable.of(!opts.readOnly),
  ];
  if (opts.placeholder) extensions.push(placeholderExt(opts.placeholder));
  if (opts.onChange)
    extensions.push(EditorView.updateListener.of((u) => u.docChanged && opts.onChange!(u.state.doc.toString())));
  return new EditorView({ parent: opts.parent, state: EditorState.create({ doc: opts.doc, extensions }) });
}

export function setDoc(view: EditorView, doc: string) {
  view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: doc } });
}
