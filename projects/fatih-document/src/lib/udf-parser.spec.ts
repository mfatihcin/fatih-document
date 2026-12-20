import { describe, expect, it } from 'vitest';
import {
    parseDocumentPropertiesXml,
    parseUdfCommentsXml,
    parseUdfContentXml,
    XmlDocumentAdapter,
    XmlNodeLike,
} from './udf-parser';

function createNodeXmlAdapter(): XmlDocumentAdapter {
    return (xml: string): XmlNodeLike => {
        const cleaned = xml
            .replace(/<\?xml[\s\S]*?\?>/gi, '')
            .replace(/<!DOCTYPE[\s\S]*?>/gi, '')
            .trim();

        const doc = new DOMParser().parseFromString(cleaned, 'application/xml');
        const parserError = doc.querySelector('parsererror');
        if (parserError) {
            throw new Error(`XML parse error: ${parserError.textContent ?? ''}`);
        }

        const toNode = (el: Element): XmlNodeLike => {
            const attrs: Record<string, string> = {};
            for (const attr of Array.from(el.attributes)) {
                attrs[attr.name] = attr.value;
            }

            const children: XmlNodeLike[] = [];
            let textContent = '';

            for (const child of Array.from(el.childNodes)) {
                if (child.nodeType === 1) {
                    children.push(toNode(child as Element));
                } else if (child.nodeType === 3 || child.nodeType === 4) {
                    textContent += child.nodeValue ?? '';
                }
            }

            return {
                tagName: el.tagName,
                attrs,
                children,
                textContent,
            };
        };

        return toNode(doc.documentElement);
    };
}

const parseXml = createNodeXmlAdapter();

describe('udf-parser', () => {
    it('documentproperties.xml içindeki UYAP doğrulama ve sicil alanlarını ayrıştırır', () => {
        const xml = `<?xml version="1.0" encoding="UTF-8" standalone="no"?>
<!DOCTYPE properties SYSTEM "http://java.sun.com/dtd/properties.dtd">
<properties>
<entry key="uyapdogrulamakodu">https://evraksorgu.example.test/verify?id=123</entry>
<entry key="uyapsicil">998877</entry>
<entry key="ekAnahtar">deger</entry>
</properties>`;

        const result = parseDocumentPropertiesXml(xml, parseXml);

        expect(result).toEqual({
            verificationUrl: 'https://evraksorgu.example.test/verify?id=123',
            registryCode: '998877',
            extras: { ekAnahtar: 'deger' },
        });
    });

    it('comments.xml içindeki yorum düğümlerini meta verileriyle birlikte okur', () => {
        const xml = `<?xml version="1.0" encoding="UTF-8" ?>
<template format_id="1.8">
<content><![CDATA[Aciklama]]></content>
<elements resolver="hvl-default">
<comment type="1" strtOffs="152" endOffs="154" indx="0" time="1797670882754" usr="MC"><paragraph><content startOffset="0" length="27" /></paragraph></comment>
<comment type="2" strtOffs="155" endOffs="158" indx="1" time="1797670982349" usr="MC"><paragraph><content startOffset="27" length="30" /></paragraph></comment>
</elements>
</template>`;

        const comments = parseUdfCommentsXml(xml, parseXml);

        expect(comments).toHaveLength(2);
        expect(comments[0]).toMatchObject({
            kind: 'comment',
            type: '1',
            startOffset: 152,
            endOffset: 154,
            index: 0,
            timestampMs: 1797670882754,
            author: 'MC',
        });
        expect(comments[0].blocks).toHaveLength(1);
    });

    it('page-break, footer pageNumber ayarları ve CDATA metni ayrıştırır', () => {
        const xml = `<?xml version="1.0" encoding="UTF-8" ?>
<template format_id="1.8">
<content><![CDATA[Ilk sayfa.
Son sayfa.]]></content>
<properties><pageFormat mediaSizeName="1" leftMargin="42.52" rightMargin="42.52" topMargin="42.52" bottomMargin="42.52" paperOrientation="1" headerFOffset="20.0" footerFOffset="20.0" /></properties>
<elements resolver="hvl-default">
<paragraph><content startOffset="0" length="10" /></paragraph>
<page-break><paragraph><content startOffset="10" length="1" /></paragraph></page-break>
<footer pageNumber-spec="BSP32_14360" pageNumber-seperator="/" pageNumber-fontBold="true" pageNumber-fontItalic="true" pageNumber-fontFace="Arial" pageNumber-fontSize="16" pageNumber-color="-16776961" color-boundary="-1" pageNumber-foreStr="Sayfa" pageNumber-pageStartNumStr="2" />
</elements>
</template>`;

        const doc = parseUdfContentXml(xml, { parseXml });

        expect(doc.formatId).toBe('1.8');
        expect(doc.rawText).toBe('Ilk sayfa.\nSon sayfa.');
        expect(doc.body.some((b) => b.kind === 'page-break')).toBe(true);
        expect(doc.footer?.pageNumber).toEqual({
            spec: 'BSP32_14360',
            separator: '/',
            fontBold: true,
            fontItalic: true,
            fontFace: 'Arial',
            fontSizePt: 16,
            colorToken: '-16776961',
            colorBoundary: -1,
            prefix: 'Sayfa',
            startNumStr: '2',
        });
    });

    it('header, tablo, urlLinkData, barkod, field/space, webID ve dış yorum/özellikleri birleştirir', () => {
        const contentXml = `<?xml version="1.0" encoding="UTF-8" ?>
<template format_id="1.8">
<content><![CDATA[Govde]]></content>
<properties><pageFormat mediaSizeName="1" leftMargin="42.5" rightMargin="42.5" topMargin="42.5" bottomMargin="14.1" paperOrientation="1" /></properties>
<elements>
<paragraph resolver="edf_1" TabSet="55.0:0:0,112.0:0:0"><content startOffset="0" length="1" /></paragraph>
<header>
  <table tableName="Sabit" columnCount="1" columnSpans="100" border="borderCell">
    <row rowName="row1" rowType="dataRow"><cell><paragraph Alignment="0"><content startOffset="0" length="5" /></paragraph></cell></row>
  </table>
</header>
<paragraph>
  <content underline="true" urlLinkData="https://www.meb.gov.tr" startOffset="0" length="7" />
  <field fieldName="strAdres" fieldType="1" isErasable="true" startOffset="7" length="6" />
  <space fieldName="strAdres" fieldType="1" isErasable="true" startOffset="13" length="1" />
  <barcode barcodeData="12345678900" startOffset="14" length="1" />
</paragraph>
</elements>
<webID id="ABCD-1234"></webID>
</template>`;

        const commentsXml = `<?xml version="1.0" encoding="UTF-8" ?>
<template format_id="1.8">
<elements>
<comment type="1" strtOffs="1" endOffs="3" indx="0" usr="MC"><paragraph><content startOffset="0" length="5" /></paragraph></comment>
</elements>
</template>`;

        const propertiesXml = `<?xml version="1.0" encoding="UTF-8" standalone="no"?>
<!DOCTYPE properties SYSTEM "http://java.sun.com/dtd/properties.dtd">
<properties>
<entry key="uyapdogrulamakodu">https://verify.example.test</entry>
<entry key="uyapsicil">12345</entry>
</properties>`;

        const doc = parseUdfContentXml(contentXml, { parseXml, commentsXml, propertiesXml });

        expect(doc.webId).toBe('ABCD-1234');
        expect(doc.header).toHaveLength(1);
        expect(doc.header?.[0].kind).toBe('table');
        expect(doc.comments).toHaveLength(1);
        expect(doc.properties).toEqual({
            verificationUrl: 'https://verify.example.test',
            registryCode: '12345',
            extras: undefined,
        });

        const secondParagraph = doc.body[1];
        expect(secondParagraph.kind).toBe('paragraph');
        if (secondParagraph.kind === 'paragraph') {
            expect(secondParagraph.children.map((c) => c.kind)).toEqual([
                'text',
                'field',
                'field',
                'barcode',
            ]);
            expect(secondParagraph.children[0]).toMatchObject({
                underline: true,
                urlLinkData: 'https://www.meb.gov.tr',
            });
            expect(secondParagraph.children[2]).toMatchObject({
                isSpace: true,
                fieldName: 'strAdres',
            });
        }
    });

    it('aynı base64 görsel içeriği için assets anahtarını hash ile tekilleştirir', () => {
        const xml = `<?xml version="1.0" encoding="UTF-8" ?>
<template format_id="1.8">
<content><![CDATA[]]></content>
<elements>
<paragraph>
  <image imageData="AAA BBB" width="10" height="20" startOffset="0" length="1" />
  <image imageData="AAABBB" width="10" height="20" startOffset="1" length="1" />
</paragraph>
</elements>
</template>`;

        const doc = parseUdfContentXml(xml, { parseXml });
        const keys = Object.keys(doc.assets);

        expect(keys).toHaveLength(1);
        expect(doc.assets[keys[0]]).toBe('AAABBB');

        const p = doc.body[0];
        if (p.kind === 'paragraph') {
            expect(p.children[0]).toMatchObject({ kind: 'image', assetId: keys[0] });
            expect(p.children[1]).toMatchObject({ kind: 'image', assetId: keys[0] });
        }
    });
});
