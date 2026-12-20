import { describe, expect, it } from 'vitest';
import { resolveStyle, sanitizeUrl, sliceRawText } from './document-layout.helper';
import { DocumentStyleDef } from './document.types';

describe('document-layout.helper', () => {
    describe('sliceRawText', () => {
        it('slices valid ranges and handles out-of-bounds safely', () => {
            expect(sliceRawText('Merhaba Dünya', 0, 7)).toBe('Merhaba');
            expect(sliceRawText('Merhaba', 8, 3)).toBe('');
            expect(sliceRawText('Merhaba', -1, 3)).toBe('');
            expect(sliceRawText('Merhaba', 2, 0)).toBe('');
        });
    });

    describe('resolveStyle', () => {
        it('resolves baseStyleRef inheritance and guards against cycles', () => {
            const styles: Record<string, DocumentStyleDef> = {
                base: { name: 'base', fontFamily: 'Times New Roman', fontSizePt: 12, bold: false },
                heading: { name: 'heading', baseStyleRef: 'base', bold: true, fontSizePt: 16 },
                cycleA: { name: 'cycleA', baseStyleRef: 'cycleB', italic: true },
                cycleB: { name: 'cycleB', baseStyleRef: 'cycleA', bold: true },
            };

            expect(resolveStyle(styles, 'heading')).toEqual({
                bold: true,
                colorToken: undefined,
                fontFamily: 'Times New Roman',
                fontSizePt: 16,
                italic: undefined,
            });

            expect(resolveStyle(styles, 'cycleA')).toEqual({
                bold: true,
                colorToken: undefined,
                fontFamily: undefined,
                fontSizePt: undefined,
                italic: true,
            });

            expect(resolveStyle(styles, 'missing')).toEqual({});
        });
    });

    describe('sanitizeUrl', () => {
        it('allows http, https, mailto and rejects unsafe protocols', () => {
            expect(sanitizeUrl('https://example.com/doc')).toBe('https://example.com/doc');
            expect(sanitizeUrl('http://example.com')).toBe('http://example.com');
            expect(sanitizeUrl('mailto:info@example.com')).toBe('mailto:info@example.com');
            expect(sanitizeUrl('javascript:alert(1)')).toBeUndefined();
            expect(sanitizeUrl('data:text/html,<script>alert(1)</script>')).toBeUndefined();
            expect(sanitizeUrl('not a url')).toBeUndefined();
        });
    });
});
