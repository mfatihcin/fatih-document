import { ChangeDetectionStrategy, Component, ViewEncapsulation, input } from '@angular/core';
import { resolveStyle, sanitizeUrl, sliceRawText } from './document-layout.helper';
import { DocumentBlock, DocumentStyleDef, InlineNode } from './document.types';

@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  selector: 'fd-block-renderer',
  standalone: true,
  templateUrl: './block-renderer.html',
})
export class BlockRenderer {
  readonly assets = input<Readonly<Record<string, string>>>({});
  readonly blocks = input.required<readonly DocumentBlock[]>();
  readonly rawText = input.required<string>();
  readonly styles = input<Readonly<Record<string, DocumentStyleDef>>>({});

  protected getInlineText(node: InlineNode): string {
    return sliceRawText(this.rawText(), node.startOffset, node.length);
  }

  protected getSafeUrl(url?: string): string | undefined {
    return sanitizeUrl(url);
  }

  protected isBold(node: InlineNode, paragraphStyleRef?: string): boolean {
    if (node.kind === 'text' && node.bold !== undefined) {
      return node.bold;
    }
    const styleRef = 'styleRef' in node ? node.styleRef : undefined;
    const resolved = resolveStyle(this.styles(), styleRef ?? paragraphStyleRef);
    return resolved.bold ?? false;
  }

  protected isItalic(node: InlineNode, paragraphStyleRef?: string): boolean {
    if (node.kind === 'text' && node.italic !== undefined) {
      return node.italic;
    }
    const styleRef = 'styleRef' in node ? node.styleRef : undefined;
    const resolved = resolveStyle(this.styles(), styleRef ?? paragraphStyleRef);
    return resolved.italic ?? false;
  }
}
