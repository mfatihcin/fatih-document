import {
  DocumentBlock,
  DocumentModel,
  InlineNode,
  ParagraphAlignment,
  ParagraphNode,
} from './document.types';

export interface EditorSelection {
  readonly anchor: number;
  readonly focus: number;
}

export interface EditorState {
  readonly document: DocumentModel;
  readonly redoStack: readonly DocumentModel[];
  readonly selection: EditorSelection;
  readonly undoStack: readonly DocumentModel[];
}

export function createEditorState(document: DocumentModel): EditorState {
  return {
    document,
    redoStack: [],
    selection: { anchor: 0, focus: 0 },
    undoStack: [],
  };
}

function pushUndo(
  state: EditorState,
  nextDocument: DocumentModel,
  nextSelection: EditorSelection,
): EditorState {
  return {
    document: nextDocument,
    redoStack: [],
    selection: nextSelection,
    undoStack: [...state.undoStack, state.document],
  };
}

function shiftInlineNodes(
  nodes: readonly InlineNode[],
  editPos: number,
  delta: number,
): readonly InlineNode[] {
  return nodes.map((node) => {
    if (node.startOffset >= editPos) {
      return { ...node, startOffset: Math.max(0, node.startOffset + delta) };
    }
    if (node.startOffset + node.length >= editPos) {
      return { ...node, length: Math.max(0, node.length + delta) };
    }
    return node;
  });
}

function shiftBlockOffsets(
  blocks: readonly DocumentBlock[],
  editPos: number,
  delta: number,
): readonly DocumentBlock[] {
  return blocks.map((block) => {
    switch (block.kind) {
      case 'paragraph':
        return { ...block, children: shiftInlineNodes(block.children, editPos, delta) };
      case 'table':
        return {
          ...block,
          rows: block.rows.map((row) => ({
            ...row,
            cells: row.cells.map((cell) => ({
              ...cell,
              blocks: shiftBlockOffsets(cell.blocks, editPos, delta),
            })),
          })),
        };
      case 'page-break':
      case 'comment':
        return { ...block, blocks: shiftBlockOffsets(block.blocks, editPos, delta) };
    }
  });
}

export function insertText(state: EditorState, text: string): EditorState {
  if (!text) {
    return state;
  }
  const start = Math.min(state.selection.anchor, state.selection.focus);
  const end = Math.max(state.selection.anchor, state.selection.focus);
  const raw = state.document.rawText;
  const nextRawText = raw.slice(0, start) + text + raw.slice(end);
  const delta = text.length - (end - start);

  const nextDoc: DocumentModel = {
    ...state.document,
    body: shiftBlockOffsets(state.document.body, start, delta),
    rawText: nextRawText,
  };
  const cursor = start + text.length;
  return pushUndo(state, nextDoc, { anchor: cursor, focus: cursor });
}

export function deleteSelection(state: EditorState): EditorState {
  const start = Math.min(state.selection.anchor, state.selection.focus);
  const end = Math.max(state.selection.anchor, state.selection.focus);
  if (start === end) {
    return state;
  }
  const raw = state.document.rawText;
  const nextRawText = raw.slice(0, start) + raw.slice(end);
  const delta = -(end - start);

  const nextDoc: DocumentModel = {
    ...state.document,
    body: shiftBlockOffsets(state.document.body, start, delta),
    rawText: nextRawText,
  };
  return pushUndo(state, nextDoc, { anchor: start, focus: start });
}

export function toggleTextFormat(
  state: EditorState,
  format: 'bold' | 'italic' | 'underline',
): EditorState {
  const start = Math.min(state.selection.anchor, state.selection.focus);
  const end = Math.max(state.selection.anchor, state.selection.focus);

  const nextBody = state.document.body.map((block): DocumentBlock => {
    if (block.kind !== 'paragraph') {
      return block;
    }
    const nextChildren = block.children.map((node) => {
      if (node.kind !== 'text') {
        return node;
      }
      const nodeEnd = node.startOffset + node.length;
      const overlaps =
        start === end
          ? start >= node.startOffset && start <= nodeEnd
          : node.startOffset < end && nodeEnd > start;
      if (!overlaps) {
        return node;
      }
      return { ...node, [format]: !node[format] };
    });
    return { ...block, children: nextChildren };
  });

  return pushUndo(state, { ...state.document, body: nextBody }, state.selection);
}

export function setParagraphAlignment(
  state: EditorState,
  paragraphIndex: number,
  alignment: ParagraphAlignment,
): EditorState {
  const nextBody = state.document.body.map((block, idx): DocumentBlock => {
    if (idx === paragraphIndex && block.kind === 'paragraph') {
      return { ...block, alignment } satisfies ParagraphNode;
    }
    return block;
  });

  return pushUndo(state, { ...state.document, body: nextBody }, state.selection);
}

export function undo(state: EditorState): EditorState {
  if (state.undoStack.length === 0) {
    return state;
  }
  const previous = state.undoStack[state.undoStack.length - 1];
  return {
    document: previous,
    redoStack: [...state.redoStack, state.document],
    selection: state.selection,
    undoStack: state.undoStack.slice(0, -1),
  };
}

export function redo(state: EditorState): EditorState {
  if (state.redoStack.length === 0) {
    return state;
  }
  const next = state.redoStack[state.redoStack.length - 1];
  return {
    document: next,
    redoStack: state.redoStack.slice(0, -1),
    selection: state.selection,
    undoStack: [...state.undoStack, state.document],
  };
}
