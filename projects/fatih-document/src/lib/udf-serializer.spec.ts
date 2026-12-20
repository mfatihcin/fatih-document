import { describe, expect, it } from 'vitest';
import { parseDocumentPropertiesXml, parseUdfContentXml } from './udf-parser';
import { serializeDocumentPropertiesXml, serializeUdfContentXml } from './udf-serializer';

describe('udf-serializer', () => {
  it('round-trips a DocumentModel through serializeUdfContentXml and parseUdfContentXml', () => {
    const sourceXml = `<?xml version="1.0" encoding="UTF-8" ?>
<template format_id="1.8">
  <content><![CDATA[Başlık
Gövde metni
Altbilgi]]></content>
  <properties>
    <pageFormat mediaSizeName="5" paperOrientation="2" leftMargin="42.5" rightMargin="42.5" topMargin="42.5" bottomMargin="42.5" />
  </properties>
  <elements resolver="hvl-default">
    <header><paragraph Alignment="1"><content startOffset="0" length="6" /></paragraph></header>
    <paragraph Alignment="0"><content startOffset="7" length="11" bold="true" urlLinkData="https://example.com" /></paragraph>
    <footer><paragraph><content startOffset="19" length="8" /></paragraph></footer>
  </elements>
  <styles>
    <style name="hvl-default" family="Times New Roman" size="12" />
  </styles>
  <webID id="doc-123" />
</template>`;

    const parsed = parseUdfContentXml(sourceXml);
    const serialized = serializeUdfContentXml(parsed);
    const reparsed = parseUdfContentXml(serialized);

    expect(reparsed.formatId).toBe(parsed.formatId);
    expect(reparsed.rawText).toBe(parsed.rawText);
    expect(reparsed.webId).toBe('doc-123');
    expect(reparsed.pageSetup?.pageSize).toBe('a4');
    expect(reparsed.header?.length).toBe(1);
    expect(reparsed.body.length).toBe(1);
    expect(reparsed.footer?.blocks.length).toBe(1);
  });

  it('round-trips tables, page-breaks, tabs, fields, barcodes, and CDATA end markers', () => {
    const sourceXml = `<?xml version="1.0" encoding="UTF-8" ?>
<template format_id="1.8">
  <content><![CDATA[A\tB]]>]]&gt;<![CDATA[C]]></content>
  <elements resolver="hvl-default">
    <paragraph>
      <content startOffset="0" length="1" />
      <tab startOffset="1" length="1" />
      <field startOffset="2" length="1" fieldName="tarih" fieldType="date" />
      <barcode startOffset="3" length="3" barcodeData="123456" />
    </paragraph>
    <table tableName="T1" columnCount="2" columnSpans="50,50">
      <row rowType="headerRow">
        <cell><paragraph><content startOffset="0" length="1" /></paragraph></cell>
        <cell><paragraph><content startOffset="2" length="1" /></paragraph></cell>
      </row>
    </table>
    <page-break />
  </elements>
  <styles />
</template>`;

    const parsed = parseUdfContentXml(sourceXml);
    const serialized = serializeUdfContentXml(parsed);
    const reparsed = parseUdfContentXml(serialized);

    expect(reparsed.rawText).toBe(parsed.rawText);
    expect(reparsed.body.length).toBe(3);
    expect(reparsed.body[1].kind).toBe('table');
    expect(reparsed.body[2].kind).toBe('page-break');
  });

  it('round-trips DocumentPropertiesMeta through serializeDocumentPropertiesXml', () => {
    const xml = serializeDocumentPropertiesXml({
      verificationUrl: 'https://evraksorgu.example.com?id=1',
      registryCode: '12345',
      extras: { customKey: 'customVal' },
    });

    const parsed = parseDocumentPropertiesXml(xml);
    expect(parsed.verificationUrl).toBe('https://evraksorgu.example.com?id=1');
    expect(parsed.registryCode).toBe('12345');
    expect(parsed.extras).toEqual({ customKey: 'customVal' });
  });
});
