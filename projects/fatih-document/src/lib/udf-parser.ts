import {
    BarcodeNode,
    CommentNode,
    DocumentBlock,
    DocumentMarginsPt,
    DocumentModel,
    DocumentPageSetup,
    DocumentPropertiesMeta,
    DocumentStyleDef,
    FieldNode,
    FooterPageNumberConfig,
    FooterSection,
    ImageNode,
    InlineNode,
    PageBreakNode,
    ParagraphAlignment,
    ParagraphNode,
    ParagraphSpacing,
    TableCellNode,
    TableNode,
    TableRowNode,
    TabNode,
    TextRunNode,
} from './document.types';

export interface XmlNodeLike {
    readonly tagName: string;
    readonly attrs: Readonly<Record<string, string>>;
    readonly children: readonly XmlNodeLike[];
    readonly textContent: string;
}

export type XmlDocumentAdapter = (xml: string) => XmlNodeLike;

export interface ParseUdfOptions {
    readonly parseXml?: XmlDocumentAdapter;
    readonly commentsXml?: string;
    readonly propertiesXml?: string;
}

export function createDomParserAdapter(): XmlDocumentAdapter {
    return (xml: string): XmlNodeLike => {
        const ParserCtor = (
            globalThis as {
                DOMParser?: new () => {
                    parseFromString(
                        s: string,
                        t: string,
                    ): {
                        documentElement: Element;
                        getElementsByTagName(n: string): HTMLCollectionOf<Element>;
                    };
                };
            }
        ).DOMParser;

        if (!ParserCtor) {
            throw new Error('DOMParser is not available in this environment. Provide ParseUdfOptions.parseXml.');
        }

        const doc = new ParserCtor().parseFromString(xml, 'application/xml');
        const parserErrors = doc.getElementsByTagName('parsererror');
        if (parserErrors.length > 0) {
            throw new Error(`Invalid XML document: ${parserErrors[0].textContent ?? 'parse error'}`);
        }

        return elementToNode(doc.documentElement);
    };
}

function elementToNode(el: Element): XmlNodeLike {
    const attrs: Record<string, string> = {};
    for (let i = 0; i < el.attributes.length; i += 1) {
        const attr = el.attributes.item(i);
        if (attr) {
            attrs[attr.name] = attr.value;
        }
    }

    const children: XmlNodeLike[] = [];
    let directText = '';

    for (let i = 0; i < el.childNodes.length; i += 1) {
        const child = el.childNodes.item(i);
        if (!child) {
            continue;
        }
        if (child.nodeType === 1) {
            children.push(elementToNode(child as Element));
        } else if (child.nodeType === 3 || child.nodeType === 4) {
            directText += child.nodeValue ?? '';
        }
    }

    return {
        tagName: el.tagName,
        attrs,
        children,
        textContent: directText,
    };
}

export function parseDocumentPropertiesXml(
    propertiesXml: string,
    parseXml: XmlDocumentAdapter = createDomParserAdapter(),
): DocumentPropertiesMeta {
    // Java properties XML dosyalarında DOCTYPE bildirimi bulunabilir; parser uyumluluğu için temizlenir.
    const sanitizedXml = propertiesXml.replace(/<!DOCTYPE\s+properties[^>]*>/i, '');
    const root = parseXml(sanitizedXml);

    const extras: Record<string, string> = {};
    let verificationUrl: string | undefined;
    let registryCode: string | undefined;

    for (const entry of root.children) {
        if (entry.tagName !== 'entry') {
            continue;
        }
        const key = entry.attrs['key']?.trim();
        if (!key) {
            continue;
        }
        const value = entry.textContent.trim();

        if (key === 'uyapdogrulamakodu') {
            verificationUrl = value || undefined;
        } else if (key === 'uyapsicil') {
            registryCode = value || undefined;
        } else {
            extras[key] = value;
        }
    }

    return {
        extras: Object.keys(extras).length > 0 ? extras : undefined,
        registryCode,
        verificationUrl,
    };
}

export function parseUdfContentXml(contentXml: string, options?: ParseUdfOptions): DocumentModel {
    const parseXml = options?.parseXml ?? createDomParserAdapter();
    const root = parseXml(contentXml);

    const formatId = root.attrs['format_id'] ?? '1.8';
    const contentEl = findChild(root, 'content');
    const rawText = extractCdataOrText(contentEl);

    const assets: Record<string, string> = {};
    const styles = parseStyles(findChild(root, 'styles'));
    const pageSetup = parsePageSetup(findChild(root, 'properties'));
    const webId = findChild(root, 'webID')?.attrs['id']?.trim() || undefined;

    const elementsEl = findChild(root, 'elements');
    const headerEl = elementsEl ? findChild(elementsEl, 'header') : undefined;
    const footerEl = elementsEl ? findChild(elementsEl, 'footer') : undefined;

    const header = headerEl ? parseBlocks(headerEl.children, assets) : undefined;
    const footer = footerEl ? parseFooter(footerEl, assets) : undefined;

    const bodyChildren = elementsEl
        ? elementsEl.children.filter((child) => child.tagName !== 'header' && child.tagName !== 'footer' && child.tagName !== 'comment')
        : [];
    const body = parseBlocks(bodyChildren, assets);

    const inlineComments = elementsEl
        ? elementsEl.children
              .filter((child) => child.tagName === 'comment')
              .map((node, idx) => parseCommentNode(node, idx, assets))
        : [];

    const externalComments = options?.commentsXml
        ? parseUdfCommentsXml(options.commentsXml, parseXml, assets)
        : [];

    const comments = [...inlineComments, ...externalComments];
    const properties = options?.propertiesXml
        ? parseDocumentPropertiesXml(options.propertiesXml, parseXml)
        : undefined;

    return {
        assets,
        body,
        comments: comments.length > 0 ? comments : undefined,
        footer,
        formatId,
        header,
        pageSetup,
        properties,
        rawText,
        styles,
        webId,
    };
}

export function parseUdfCommentsXml(
    commentsXml: string,
    parseXml: XmlDocumentAdapter = createDomParserAdapter(),
    assets: Record<string, string> = {},
): CommentNode[] {
    const root = parseXml(commentsXml);
    const elementsEl = findChild(root, 'elements') ?? root;

    return elementsEl.children
        .filter((child) => child.tagName === 'comment')
        .map((node, index) => parseCommentNode(node, index, assets));
}

function parseCommentNode(node: XmlNodeLike, fallbackIndex: number, assets: Record<string, string>): CommentNode {
    return {
        author: node.attrs['usr'] || undefined,
        blocks: parseBlocks(node.children, assets),
        endOffset: toInt(node.attrs['endOffs'], 0),
        index: toInt(node.attrs['indx'], fallbackIndex),
        kind: 'comment',
        startOffset: toInt(node.attrs['strtOffs'], 0),
        timestampMs: toOptionalInt(node.attrs['time']),
        type: node.attrs['type'] ?? '0',
    };
}

function parsePageSetup(propertiesEl: XmlNodeLike | undefined): DocumentPageSetup | undefined {
    const pageFormat = propertiesEl ? findChild(propertiesEl, 'pageFormat') : undefined;
    if (!pageFormat) {
        return undefined;
    }

    const mediaSizeName = pageFormat.attrs['mediaSizeName'];
    const orientation = pageFormat.attrs['paperOrientation'] === '0' ? 'landscape' : 'portrait';

    const marginsPt: DocumentMarginsPt = {
        bottom: toFloat(pageFormat.attrs['bottomMargin'], 42.52),
        left: toFloat(pageFormat.attrs['leftMargin'], 42.52),
        right: toFloat(pageFormat.attrs['rightMargin'], 42.52),
        top: toFloat(pageFormat.attrs['topMargin'], 42.52),
    };

    return {
        footerOffsetPt: toOptionalFloat(pageFormat.attrs['footerFOffset']),
        headerOffsetPt: toOptionalFloat(pageFormat.attrs['headerFOffset']),
        marginsPt,
        orientation,
        pageSize: mediaSizeName === '0' ? 'letter' : 'a4',
    };
}

function parseStyles(stylesEl: XmlNodeLike | undefined): Record<string, DocumentStyleDef> {
    const result: Record<string, DocumentStyleDef> = {};
    if (!stylesEl) {
        return result;
    }

    for (const styleEl of stylesEl.children) {
        if (styleEl.tagName !== 'style') {
            continue;
        }
        const name = styleEl.attrs['name'];
        if (!name) {
            continue;
        }
        result[name] = {
            baseStyleRef: styleEl.attrs['resolver'] || undefined,
            bold: toOptionalBool(styleEl.attrs['bold']),
            colorToken: styleEl.attrs['foreground'] || undefined,
            description: styleEl.attrs['description'] || undefined,
            fontFamily: styleEl.attrs['family'] || undefined,
            fontSizePt: toOptionalFloat(styleEl.attrs['size']),
            italic: toOptionalBool(styleEl.attrs['italic']),
            name,
        };
    }

    return result;
}

function parseFooter(footerEl: XmlNodeLike, assets: Record<string, string>): FooterSection {
    const attrs = footerEl.attrs;
    const hasPageNumber =
        'pageNumber-spec' in attrs ||
        'pageNumber-foreStr' in attrs ||
        'pageNumber-pageStartNumStr' in attrs ||
        'pageNumber-fontSize' in attrs;

    const pageNumber: FooterPageNumberConfig | undefined = hasPageNumber
        ? {
              colorBoundary: toOptionalInt(attrs['color-boundary']),
              colorToken: attrs['pageNumber-color'] || undefined,
              fontBold: toOptionalBool(attrs['pageNumber-fontBold']),
              fontFace: attrs['pageNumber-fontFace'] || undefined,
              fontItalic: toOptionalBool(attrs['pageNumber-fontItalic']),
              fontSizePt: toOptionalFloat(attrs['pageNumber-fontSize']),
              prefix: attrs['pageNumber-foreStr'] || undefined,
              separator: attrs['pageNumber-seperator'] || undefined,
              spec: attrs['pageNumber-spec'] || undefined,
              startNumStr: attrs['pageNumber-pageStartNumStr'] || undefined,
          }
        : undefined;

    return {
        blocks: parseBlocks(footerEl.children, assets),
        pageNumber,
    };
}

function parseBlocks(nodes: readonly XmlNodeLike[], assets: Record<string, string>): DocumentBlock[] {
    const blocks: DocumentBlock[] = [];

    for (const node of nodes) {
        switch (node.tagName) {
            case 'paragraph':
                blocks.push(parseParagraph(node, assets));
                break;
            case 'table':
                blocks.push(parseTable(node, assets));
                break;
            case 'page-break': {
                const pageBreak: PageBreakNode = {
                    blocks: parseBlocks(node.children, assets),
                    kind: 'page-break',
                };
                blocks.push(pageBreak);
                break;
            }
            case 'comment':
                blocks.push(parseCommentNode(node, blocks.length, assets));
                break;
            default:
                break;
        }
    }

    return blocks;
}

function parseParagraph(node: XmlNodeLike, assets: Record<string, string>): ParagraphNode {
    const spacing = parseSpacing(node.attrs);
    const children: InlineNode[] = [];

    for (const child of node.children) {
        switch (child.tagName) {
            case 'content': {
                const run: TextRunNode = {
                    bold: toOptionalBool(child.attrs['bold']),
                    italic: toOptionalBool(child.attrs['italic']),
                    kind: 'text',
                    length: toInt(child.attrs['length'], 0),
                    startOffset: toInt(child.attrs['startOffset'], 0),
                    styleRef: child.attrs['resolver'] || child.attrs['name'] || undefined,
                    underline: toOptionalBool(child.attrs['underline']),
                    urlLinkData: child.attrs['urlLinkData'] || undefined,
                };
                children.push(run);
                break;
            }
            case 'tab': {
                const tab: TabNode = {
                    kind: 'tab',
                    length: toInt(child.attrs['length'], 1),
                    startOffset: toInt(child.attrs['startOffset'], 0),
                    styleRef: child.attrs['resolver'] || undefined,
                };
                children.push(tab);
                break;
            }
            case 'field':
            case 'space': {
                const field: FieldNode = {
                    erasable: toOptionalBool(child.attrs['isErasable']),
                    fieldName: child.attrs['fieldName'] ?? child.tagName,
                    fieldType: child.attrs['fieldType'] || undefined,
                    isSpace: child.tagName === 'space' ? true : undefined,
                    kind: 'field',
                    length: toInt(child.attrs['length'], 0),
                    startOffset: toInt(child.attrs['startOffset'], 0),
                    styleRef: child.attrs['resolver'] || undefined,
                };
                children.push(field);
                break;
            }
            case 'image': {
                const assetId = registerBase64Asset(assets, child.attrs['imageData']);
                const image: ImageNode = {
                    assetId,
                    heightPt: toFloat(child.attrs['height'], 0),
                    kind: 'image',
                    length: toInt(child.attrs['length'], 1),
                    startOffset: toInt(child.attrs['startOffset'], 0),
                    widthPt: toFloat(child.attrs['width'], 0),
                };
                children.push(image);
                break;
            }
            case 'barcode': {
                const barcode: BarcodeNode = {
                    barcodeData: child.attrs['barcodeData'] ?? '',
                    kind: 'barcode',
                    length: toInt(child.attrs['length'], 1),
                    startOffset: toInt(child.attrs['startOffset'], 0),
                    styleRef: child.attrs['resolver'] || undefined,
                };
                children.push(barcode);
                break;
            }
            default:
                break;
        }
    }

    return {
        alignment: mapAlignment(node.attrs['Alignment']),
        children,
        kind: 'paragraph',
        spacing,
        styleRef: node.attrs['resolver'] || node.attrs['name'] || undefined,
    };
}

function parseTable(node: XmlNodeLike, assets: Record<string, string>): TableNode {
    const columnSpans = parseNumberList(node.attrs['columnSpans']);
    const columnCount = toInt(node.attrs['columnCount'], columnSpans.length || 1);
    const rows: TableRowNode[] = [];

    for (const child of node.children) {
        if (child.tagName !== 'row') {
            continue;
        }
        const cells: TableCellNode[] = child.children
            .filter((cell) => cell.tagName === 'cell')
            .map((cell) => ({
                blocks: parseBlocks(cell.children, assets),
                borderRef: cell.attrs['border'] || undefined,
            }));

        rows.push({
            cells,
            columnSpans: child.attrs['columnSpans'] ? parseNumberList(child.attrs['columnSpans']) : undefined,
            heightPt: toOptionalFloat(child.attrs['height']),
            rowType: child.attrs['rowType'] === 'headerRow' ? 'headerRow' : 'dataRow',
        });
    }

    return {
        borderRef: node.attrs['border'] || undefined,
        columnCount,
        columnSpans,
        kind: 'table',
        rows,
        tableName: node.attrs['tableName'] || undefined,
    };
}

function parseSpacing(attrs: Readonly<Record<string, string>>): ParagraphSpacing | undefined {
    const leftIndentPt = toOptionalFloat(attrs['LeftIndent']);
    const rightIndentPt = toOptionalFloat(attrs['RightIndent']);
    const hangingPt = toOptionalFloat(attrs['Hanging']);
    const lineSpacing = toOptionalFloat(attrs['LineSpacing']);
    const spaceAbovePt = toOptionalFloat(attrs['SpaceAbove']);
    const spaceBelowPt = toOptionalFloat(attrs['SpaceBelow']);
    const tabStopsPt = attrs['TabSet'] ? parseTabSet(attrs['TabSet']) : undefined;

    if (
        leftIndentPt === undefined &&
        rightIndentPt === undefined &&
        hangingPt === undefined &&
        lineSpacing === undefined &&
        spaceAbovePt === undefined &&
        spaceBelowPt === undefined &&
        !tabStopsPt
    ) {
        return undefined;
    }

    return {
        hangingPt,
        leftIndentPt,
        lineSpacing,
        rightIndentPt,
        spaceAbovePt,
        spaceBelowPt,
        tabStopsPt,
    };
}

function parseTabSet(tabSet: string): number[] {
    return tabSet
        .split(',')
        .map((entry) => Number.parseFloat(entry.split(':')[0] ?? ''))
        .filter((n) => Number.isFinite(n));
}

function parseNumberList(raw: string | undefined): number[] {
    if (!raw) {
        return [];
    }
    return raw
        .split(',')
        .map((s) => Number.parseFloat(s.trim()))
        .filter((n) => Number.isFinite(n));
}

function mapAlignment(raw: string | undefined): ParagraphAlignment | undefined {
    switch (raw) {
        case '0':
            return 'left';
        case '1':
            return 'center';
        case '2':
            return 'right';
        case '3':
            return 'justify';
        default:
            return undefined;
    }
}

function registerBase64Asset(assets: Record<string, string>, imageData: string | undefined): string {
    const normalized = (imageData ?? '').replace(/\s+/g, '');
    const key = `asset_${hashContent64(normalized)}`;
    if (!(key in assets)) {
        assets[key] = normalized;
    }
    return key;
}

function hashContent64(input: string): string {
    let h1 = 0x811c9dc5;
    let h2 = 0x01000193;

    for (let i = 0; i < input.length; i += 1) {
        const code = input.charCodeAt(i);
        h1 ^= code;
        h1 = Math.imul(h1, 0x01000193);
        h2 ^= code + (i & 0xff);
        h2 = Math.imul(h2, 0x85ebca6b);
    }

    return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

function extractCdataOrText(node: XmlNodeLike | undefined): string {
    if (!node) {
        return '';
    }
    return node.textContent;
}

function findChild(parent: XmlNodeLike, tagName: string): XmlNodeLike | undefined {
    return parent.children.find((child) => child.tagName === tagName);
}

function toInt(raw: string | undefined, fallback: number): number {
    if (raw === undefined) {
        return fallback;
    }
    const parsed = Number.parseInt(raw, 10);
    return Number.isFinite(parsed) ? parsed : fallback;
}

function toOptionalInt(raw: string | undefined): number | undefined {
    if (raw === undefined || raw.trim() === '') {
        return undefined;
    }
    const parsed = Number.parseInt(raw, 10);
    return Number.isFinite(parsed) ? parsed : undefined;
}

function toFloat(raw: string | undefined, fallback: number): number {
    if (raw === undefined) {
        return fallback;
    }
    const parsed = Number.parseFloat(raw);
    return Number.isFinite(parsed) ? parsed : fallback;
}

function toOptionalFloat(raw: string | undefined): number | undefined {
    if (raw === undefined || raw.trim() === '') {
        return undefined;
    }
    const parsed = Number.parseFloat(raw);
    return Number.isFinite(parsed) ? parsed : undefined;
}

function toOptionalBool(raw: string | undefined): boolean | undefined {
    if (raw === 'true') {
        return true;
    }
    if (raw === 'false') {
        return false;
    }
    return undefined;
}
