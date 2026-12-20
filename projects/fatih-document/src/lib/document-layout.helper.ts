import { DocumentStyleDef } from './document.types';

export interface ResolvedStyle {
    readonly bold?: boolean;
    readonly colorToken?: string;
    readonly fontFamily?: string;
    readonly fontSizePt?: number;
    readonly italic?: boolean;
}

const ALLOWED_URL_PROTOCOLS = new Set(['http:', 'https:', 'mailto:']);

/**
 * Slices `rawText` safely using `startOffset` and `length`.
 */
export function sliceRawText(rawText: string, startOffset: number, length: number): string {
    if (!rawText || length <= 0 || startOffset < 0 || startOffset >= rawText.length) {
        return '';
    }
    return rawText.slice(startOffset, startOffset + length);
}

/**
 * Resolves a `styleRef` against `styles`, walking `baseStyleRef` inheritance
 * with cycle protection.
 */
export function resolveStyle(
    styles: Readonly<Record<string, DocumentStyleDef>>,
    styleRef?: string,
): ResolvedStyle {
    if (!styleRef || !styles[styleRef]) {
        return {};
    }

    const chain: DocumentStyleDef[] = [];
    const visited = new Set<string>();
    let currentKey: string | undefined = styleRef;

    while (currentKey && !visited.has(currentKey)) {
        const def: DocumentStyleDef | undefined = styles[currentKey];
        if (!def) {
            break;
        }
        visited.add(currentKey);
        chain.push(def);
        currentKey = def.baseStyleRef;
    }

    // Apply from root base style down to the most specific style.
    let resolved: ResolvedStyle = {};
    for (let i = chain.length - 1; i >= 0; i -= 1) {
        const def = chain[i];
        resolved = {
            bold: def.bold ?? resolved.bold,
            colorToken: def.colorToken ?? resolved.colorToken,
            fontFamily: def.fontFamily ?? resolved.fontFamily,
            fontSizePt: def.fontSizePt ?? resolved.fontSizePt,
            italic: def.italic ?? resolved.italic,
        };
    }

    return resolved;
}

/**
 * Sanitizes external URLs, allowing only `http:`, `https:`, and `mailto:`.
 */
export function sanitizeUrl(url?: string): string | undefined {
    const trimmed = url?.trim();
    if (!trimmed) {
        return undefined;
    }

    try {
        const parsed = new URL(trimmed);
        return ALLOWED_URL_PROTOCOLS.has(parsed.protocol.toLowerCase()) ? trimmed : undefined;
    } catch {
        return undefined;
    }
}
