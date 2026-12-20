import { describe, expect, it } from 'vitest';
import { DocumentModel } from './document.types';
import {
  createEditorState,
  deleteSelection,
  insertText,
  redo,
  setParagraphAlignment,
  toggleTextFormat,
  undo,
} from './editor-engine';

const BASE_DOC: DocumentModel = {
  assets: {},
  body: [
    {
      kind: 'paragraph',
      alignment: 'left',
      children: [{ kind: 'text', startOffset: 0, length: 7 }],
    },
  ],
  formatId: '1.8',
  rawText: 'Merhaba',
  styles: {},
};

describe('editor-engine', () => {
  it('inserts and deletes text while updating inline offsets', () => {
    let state = createEditorState(BASE_DOC);
    state = { ...state, selection: { anchor: 7, focus: 7 } };
    state = insertText(state, ' Dünya');

    expect(state.document.rawText).toBe('Merhaba Dünya');
    const para = state.document.body[0];
    expect(para.kind).toBe('paragraph');
    if (para.kind === 'paragraph') {
      expect(para.children[0].length).toBe(13);
    }

    state = { ...state, selection: { anchor: 7, focus: 13 } };
    state = deleteSelection(state);
    expect(state.document.rawText).toBe('Merhaba');
  });

  it('toggles formatting, sets alignment, and supports undo/redo', () => {
    let state = createEditorState(BASE_DOC);
    state = { ...state, selection: { anchor: 0, focus: 7 } };
    state = toggleTextFormat(state, 'bold');
    state = setParagraphAlignment(state, 0, 'center');

    const para = state.document.body[0];
    if (para.kind === 'paragraph') {
      expect(para.alignment).toBe('center');
      expect(para.children[0].kind === 'text' && para.children[0].bold).toBe(true);
    }

    state = undo(state);
    const afterUndo = state.document.body[0];
    if (afterUndo.kind === 'paragraph') {
      expect(afterUndo.alignment).toBe('left');
    }

    state = redo(state);
    const afterRedo = state.document.body[0];
    if (afterRedo.kind === 'paragraph') {
      expect(afterRedo.alignment).toBe('center');
    }
  });
});
