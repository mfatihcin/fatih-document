import {
  ChangeDetectionStrategy,
  Component,
  ViewEncapsulation,
  input,
  output,
  signal,
} from '@angular/core';

export type ToolbarCommandId =
  | 'new'
  | 'open'
  | 'save'
  | 'print'
  | 'sign'
  | 'undo'
  | 'redo'
  | 'cut'
  | 'copy'
  | 'paste'
  | 'bold'
  | 'italic'
  | 'underline'
  | 'align-left'
  | 'align-center'
  | 'align-right'
  | 'align-justify'
  | 'insert-table'
  | 'insert-page-break'
  | 'insert-comment';

export type RibbonTabId = 'giris' | 'ekle' | 'sayfa-duzeni' | 'gorunum';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  selector: 'fd-editor-toolbar',
  standalone: true,
  styleUrl: './editor-toolbar.css',
  templateUrl: './editor-toolbar.html',
})
export class EditorToolbar {
  readonly canRedo = input<boolean>(false);
  readonly canUndo = input<boolean>(false);
  readonly fontFamilies = input<readonly string[]>([
    'Times New Roman',
    'Arial',
    'Calibri',
    'Tahoma',
    'Verdana',
  ]);
  readonly fontSizes = input<readonly number[]>([
    8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 36, 48, 72,
  ]);

  readonly command = output<ToolbarCommandId>();
  readonly fontFamilyChange = output<string>();
  readonly fontSizeChange = output<number>();

  protected readonly activeTab = signal<RibbonTabId>('giris');
  protected readonly tabs: ReadonlyArray<{ id: RibbonTabId; label: string }> = [
    { id: 'giris', label: 'Giriş' },
    { id: 'ekle', label: 'Ekle' },
    { id: 'sayfa-duzeni', label: 'Sayfa Düzeni' },
    { id: 'gorunum', label: 'Görünüm' },
  ];

  protected selectTab(tabId: RibbonTabId): void {
    this.activeTab.set(tabId);
  }

  protected emitCommand(cmd: ToolbarCommandId): void {
    this.command.emit(cmd);
  }

  protected onFontFamilyChange(event: Event): void {
    const target = event.target as HTMLSelectElement | null;
    if (target?.value) {
      this.fontFamilyChange.emit(target.value);
    }
  }

  protected onFontSizeChange(event: Event): void {
    const target = event.target as HTMLSelectElement | null;
    const size = Number(target?.value);
    if (!Number.isNaN(size) && size > 0) {
      this.fontSizeChange.emit(size);
    }
  }
}
