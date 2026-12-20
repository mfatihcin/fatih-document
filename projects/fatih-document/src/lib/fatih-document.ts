import { ChangeDetectionStrategy, Component, ViewEncapsulation, input } from '@angular/core';
import { BlockRenderer } from './block-renderer';
import { DocumentModel, FooterPageNumberConfig } from './document.types';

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
  imports: [BlockRenderer],
  selector: 'fd-fatih-document',
  standalone: true,
  styleUrl: './fatih-document.css',
  templateUrl: './fatih-document.html',
})
export class FatihDocument {
  readonly document = input<DocumentModel | null>(null);
  readonly signatureInfo = input<SignatureInfo | null>(null);

  protected formatPageNumber(config: FooterPageNumberConfig, pageNumber = 1, totalPages = 1): string {
    const prefix = config.prefix ?? '';
    const separator = config.separator ?? ' / ';
    return `${prefix}${pageNumber}${separator}${totalPages}`;
  }
}
