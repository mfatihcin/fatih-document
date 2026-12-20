export type DocumentBlock = CommentNode | PageBreakNode | ParagraphNode | TableNode;
export type DocumentPageSize = 'a4' | 'letter';
export type InlineNode = BarcodeNode | FieldNode | ImageNode | TabNode | TextRunNode;
export type PageOrientation = 'landscape' | 'portrait';
export type ParagraphAlignment = 'center' | 'justify' | 'left' | 'right';

export interface BarcodeNode {
  readonly barcodeData: string;
  readonly kind: 'barcode';
  readonly length: number;
  readonly startOffset: number;
  readonly styleRef?: string;
}

export interface CommentNode {
  readonly author?: string;
  readonly blocks: readonly DocumentBlock[];
  readonly endOffset: number;
  readonly index: number;
  readonly kind: 'comment';
  readonly startOffset: number;
  readonly timestampMs?: number;
  readonly type: string;
}

export interface DocumentMarginsPt {
  readonly bottom: number;
  readonly left: number;
  readonly right: number;
  readonly top: number;
}

export interface DocumentModel {
  readonly assets: Readonly<Record<string, string>>;
  readonly body: readonly DocumentBlock[];
  readonly comments?: readonly CommentNode[];
  readonly footer?: FooterSection;
  readonly formatId: string;
  readonly header?: readonly DocumentBlock[];
  readonly pageSetup?: DocumentPageSetup;
  readonly properties?: DocumentPropertiesMeta;
  readonly rawText: string;
  readonly styles: Readonly<Record<string, DocumentStyleDef>>;
  readonly webId?: string;
}

export interface DocumentPageSetup {
  readonly footerOffsetPt?: number;
  readonly headerOffsetPt?: number;
  readonly marginsPt: DocumentMarginsPt;
  readonly orientation: PageOrientation;
  readonly pageSize: DocumentPageSize;
}

export interface DocumentPropertiesMeta {
  readonly extras?: Readonly<Record<string, string>>;
  readonly registryCode?: string;
  readonly verificationUrl?: string;
}

export interface DocumentStyleDef {
  readonly baseStyleRef?: string;
  readonly bold?: boolean;
  readonly colorToken?: string;
  readonly description?: string;
  readonly fontFamily?: string;
  readonly fontSizePt?: number;
  readonly italic?: boolean;
  readonly name: string;
}

export interface FieldNode {
  readonly erasable?: boolean;
  readonly fieldName: string;
  readonly fieldType?: string;
  readonly isSpace?: boolean;
  readonly kind: 'field';
  readonly length: number;
  readonly startOffset: number;
  readonly styleRef?: string;
}

export interface FooterPageNumberConfig {
  readonly colorBoundary?: number;
  readonly colorToken?: string;
  readonly fontBold?: boolean;
  readonly fontFace?: string;
  readonly fontItalic?: boolean;
  readonly fontSizePt?: number;
  readonly prefix?: string;
  readonly separator?: string;
  readonly spec?: string;
  readonly startNumStr?: string;
}

export interface FooterSection {
  readonly blocks: readonly DocumentBlock[];
  readonly pageNumber?: FooterPageNumberConfig;
}

export interface ImageNode {
  readonly assetId: string;
  readonly heightPt: number;
  readonly kind: 'image';
  readonly length: number;
  readonly startOffset: number;
  readonly widthPt: number;
}

export interface PageBreakNode {
  readonly blocks: readonly DocumentBlock[];
  readonly kind: 'page-break';
}

export interface ParagraphNode {
  readonly alignment?: ParagraphAlignment;
  readonly children: readonly InlineNode[];
  readonly kind: 'paragraph';
  readonly spacing?: ParagraphSpacing;
  readonly styleRef?: string;
}

export interface ParagraphSpacing {
  readonly hangingPt?: number;
  readonly leftIndentPt?: number;
  readonly lineSpacing?: number;
  readonly rightIndentPt?: number;
  readonly spaceAbovePt?: number;
  readonly spaceBelowPt?: number;
  readonly tabStopsPt?: readonly number[];
}

export interface TableCellNode {
  readonly blocks: readonly DocumentBlock[];
  readonly borderRef?: string;
}

export interface TableNode {
  readonly borderRef?: string;
  readonly columnCount: number;
  readonly columnSpans: readonly number[];
  readonly kind: 'table';
  readonly rows: readonly TableRowNode[];
  readonly tableName?: string;
}

export interface TableRowNode {
  readonly cells: readonly TableCellNode[];
  readonly columnSpans?: readonly number[];
  readonly heightPt?: number;
  readonly rowType: 'headerRow' | 'dataRow';
}

export interface TabNode {
  readonly kind: 'tab';
  readonly length: number;
  readonly startOffset: number;
  readonly styleRef?: string;
}

export interface TextRunNode {
  readonly bold?: boolean;
  readonly italic?: boolean;
  readonly kind: 'text';
  readonly length: number;
  readonly startOffset: number;
  readonly styleRef?: string;
  readonly underline?: boolean;
  readonly urlLinkData?: string;
}
