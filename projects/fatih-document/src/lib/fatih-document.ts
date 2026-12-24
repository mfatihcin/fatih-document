import {
  ChangeDetectionStrategy,
  Component,
  ViewEncapsulation,
  computed,
  effect,
  input,
  output,
  signal,
} from '@angular/core';
import { BlockRenderer } from './block-renderer';
import { DocumentModel, FooterPageNumberConfig } from './document.types';
import {
  EditorState,
  createEditorState,
  redo,
  setParagraphAlignment,
  toggleTextFormat,
  undo,
} from './editor-engine';
import { EditorToolbar, ToolbarCommandId } from './editor-toolbar';

export type SignatureTimestampStatus = 'YOK' | 'DOGRULANDI' | 'DOGRULANAMADI';

export interface SignatureInfo {
  readonly algorithm?: string;
  readonly fileName?: string;
  readonly signed: boolean;
  readonly signerName?: string;
  readonly signerSubjectDn?: string;
  readonly signingTime?: string;
  readonly timestampMessage?: string;
  readonly timestampStatus?: SignatureTimestampStatus;
  readonly trustedTime?: string | null;
}

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  imports: [BlockRenderer, EditorToolbar],
  selector: 'fd-fatih-document',
  standalone: true,
  styleUrl: './fatih-document.css',
  templateUrl: './fatih-document.html',
})
export class FatihDocument {
  readonly document = input<DocumentModel | null>(null);
  readonly editable = input<boolean>(false);
  readonly signatureInfo = input<SignatureInfo | null>(null);

  readonly stateChange = output<EditorState>();

  protected readonly editorState = signal<EditorState | null>(null);
  protected readonly activeDocument = computed(
    () => this.editorState()?.document ?? this.document(),
  );
  protected readonly canUndo = computed(() => (this.editorState()?.undoStack.length ?? 0) > 0);
  protected readonly canRedo = computed(() => (this.editorState()?.redoStack.length ?? 0) > 0);

  constructor() {
    effect(() => {
      const doc = this.document();
      this.editorState.set(doc ? createEditorState(doc) : null);
    });
  }

  protected onBodyInput(event: Event): void {
    const current = this.editorState();
    const target = event.target as HTMLElement | null;
    if (!current || !target) {
      return;
    }

    const nextText = target.textContent ?? '';
    if (nextText === current.document.rawText) {
      return;
    }

    const nextState: EditorState = {
      ...current,
      document: {
        ...current.document,
        rawText: nextText,
      },
      redoStack: [],
      undoStack: [...current.undoStack, current.document],
    };
    this.editorState.set(nextState);
    this.stateChange.emit(nextState);
  }

  protected onToolbarCommand(cmd: ToolbarCommandId): void {
    const current = this.editorState();
    if (!current) {
      return;
    }

    let next;
    switch (cmd) {
      case 'bold':
      case 'italic':
      case 'underline':
        next = toggleTextFormat(current, cmd);
        break;
      case 'align-left':
        next = setParagraphAlignment(current, 0, 'left');
        break;
      case 'align-center':
        next = setParagraphAlignment(current, 0, 'center');
        break;
      case 'align-right':
        next = setParagraphAlignment(current, 0, 'right');
        break;
      case 'align-justify':
        next = setParagraphAlignment(current, 0, 'justify');
        break;
      case 'undo':
        next = undo(current);
        break;
      case 'redo':
        next = redo(current);
        break;
      default:
        return;
    }

    if (next !== current) {
      this.editorState.set(next);
      this.stateChange.emit(next);
    }
  }

  protected formatPageNumber(
    config: FooterPageNumberConfig,
    pageNumber = 1,
    totalPages = 1,
  ): string {
    const prefix = config.prefix ?? '';
    const separator = config.separator ?? ' / ';
    return `${prefix}${pageNumber}${separator}${totalPages}`;
  }
}
