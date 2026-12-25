import {
  DocumentBlock,
  DocumentModel,
  DocumentPageSetup,
  DocumentPropertiesMeta,
  DocumentStyleDef,
  InlineNode,
  ParagraphAlignment,
} from './document.types';

function escapeXmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeXmlText(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function escapeCdata(value: string): string {
  return value.replace(/\]\]>/g, ']]]]><![CDATA[>');
}

function alignmentToAttr(alignment?: ParagraphAlignment): string | undefined {
  switch (alignment) {
    case 'left':
      return '0';
    case 'center':
      return '1';
    case 'right':
      return '2';
    case 'justify':
      return '3';
    default:
      return undefined;
  }
}

function attrsToString(attrs: Record<string, string | number | boolean | undefined>): string {
  const parts: string[] = [];
  for (const [key, val] of Object.entries(attrs)) {
    if (val !== undefined) {
      parts.push(`${key}="${escapeXmlAttr(String(val))}"`);
    }
  }
  return parts.length > 0 ? ' ' + parts.join(' ') : '';
}

function serializeInline(node: InlineNode, assets: Readonly<Record<string, string>>): string {
  switch (node.kind) {
    case 'text':
      return `<content${attrsToString({
        startOffset: node.startOffset,
        length: node.length,
        bold: node.bold,
        italic: node.italic,
        underline: node.underline,
        urlLinkData: node.urlLinkData,
        resolver: node.styleRef,
      })} />`;
    case 'tab':
      return `<tab${attrsToString({
        startOffset: node.startOffset,
        length: node.length,
        resolver: node.styleRef,
      })} />`;
    case 'field':
      if (node.isSpace) {
        return `<space${attrsToString({
          startOffset: node.startOffset,
          length: node.length,
        })} />`;
      }
      return `<field${attrsToString({
        startOffset: node.startOffset,
        length: node.length,
        fieldName: node.fieldName,
        fieldType: node.fieldType,
        isErasable: node.erasable,
        resolver: node.styleRef,
      })} />`;
    case 'image':
      return `<image${attrsToString({
        startOffset: node.startOffset,
        length: node.length,
        width: node.widthPt,
        height: node.heightPt,
        imageData: assets[node.assetId],
      })} />`;
    case 'barcode':
      return `<barcode${attrsToString({
        startOffset: node.startOffset,
        length: node.length,
        barcodeData: node.barcodeData,
        resolver: node.styleRef,
      })} />`;
  }
}

function serializeBlock(block: DocumentBlock, assets: Readonly<Record<string, string>>): string {
  switch (block.kind) {
    case 'paragraph': {
      const attrs = attrsToString({
        Alignment: alignmentToAttr(block.alignment),
        resolver: block.styleRef,
        LeftIndent: block.spacing?.leftIndentPt,
        RightIndent: block.spacing?.rightIndentPt,
        Hanging: block.spacing?.hangingPt,
        LineSpacing: block.spacing?.lineSpacing,
        SpaceAbove: block.spacing?.spaceAbovePt,
        SpaceBelove: block.spacing?.spaceBelowPt,
      });
      const children = block.children.map((c) => serializeInline(c, assets)).join('');
      return `<paragraph${attrs}>${children}</paragraph>`;
    }
    case 'table': {
      const tableAttrs = attrsToString({
        tableName: block.tableName,
        columnCount: block.columnCount,
        columnSpans: block.columnSpans.join(','),
        border: block.borderRef,
      });
      const rows = block.rows
        .map((row) => {
          const rowAttrs = attrsToString({
            rowType: row.rowType,
            height: row.heightPt,
            columnSpans: row.columnSpans?.join(','),
          });
          const cells = row.cells
            .map((cell) => {
              const cellAttrs = attrsToString({ border: cell.borderRef });
              const cellBlocks = cell.blocks.map((b) => serializeBlock(b, assets)).join('');
              return `<cell${cellAttrs}>${cellBlocks}</cell>`;
            })
            .join('');
          return `<row${rowAttrs}>${cells}</row>`;
        })
        .join('');
      return `<table${tableAttrs}>${rows}</table>`;
    }
    case 'page-break': {
      const inner = block.blocks.map((b) => serializeBlock(b, assets)).join('');
      return `<page-break>${inner}</page-break>`;
    }
    case 'comment': {
      const attrs = attrsToString({
        type: block.type,
        strtOffs: block.startOffset,
        endOffs: block.endOffset,
        indx: block.index,
        time: block.timestampMs,
        usr: block.author,
      });
      const inner = block.blocks.map((b) => serializeBlock(b, assets)).join('');
      return `<comment${attrs}>${inner}</comment>`;
    }
  }
}

function serializePageSetup(pageSetup?: DocumentPageSetup): string {
  if (!pageSetup) {
    return '';
  }
  const attrs = attrsToString({
    mediaSizeName: pageSetup.pageSize === 'letter' ? '3' : '1',
    paperOrientation: pageSetup.orientation === 'landscape' ? '2' : '1',
    leftMargin: pageSetup.marginsPt.left,
    rightMargin: pageSetup.marginsPt.right,
    topMargin: pageSetup.marginsPt.top,
    bottomMargin: pageSetup.marginsPt.bottom,
    headerFOffset: pageSetup.headerOffsetPt,
    footerFOffset: pageSetup.footerOffsetPt,
  });
  return `<properties><pageFormat${attrs} /></properties>`;
}

function serializeStyles(styles: Readonly<Record<string, DocumentStyleDef>>): string {
  const entries = Object.values(styles);
  if (entries.length === 0) {
    return '<styles />';
  }
  const items = entries
    .map(
      (s) =>
        `<style${attrsToString({
          name: s.name,
          description: s.description,
          family: s.fontFamily,
          size: s.fontSizePt,
          bold: s.bold,
          italic: s.italic,
          foreground: s.colorToken,
          resolver: s.baseStyleRef,
        })} />`,
    )
    .join('');
  return `<styles>${items}</styles>`;
}

/**
 * Serializes a `DocumentModel` into UYAP `content.xml`.
 */
export function serializeUdfContentXml(model: DocumentModel): string {
  const headerXml = model.header?.length
    ? `<header>${model.header.map((b) => serializeBlock(b, model.assets)).join('')}</header>`
    : '';
  const bodyXml = model.body.map((b) => serializeBlock(b, model.assets)).join('');
  const footerXml = model.footer?.blocks?.length
    ? `<footer>${model.footer.blocks.map((b) => serializeBlock(b, model.assets)).join('')}</footer>`
    : '';
  const webIdXml = model.webId ? `<webID${attrsToString({ id: model.webId })} />` : '';

  return [
    '<?xml version="1.0" encoding="UTF-8" ?>',
    `<template${attrsToString({ format_id: model.formatId })}>`,
    `<content><![CDATA[${escapeCdata(model.rawText)}]]></content>`,
    serializePageSetup(model.pageSetup),
    `<elements resolver="hvl-default">${headerXml}${bodyXml}${footerXml}</elements>`,
    serializeStyles(model.styles),
    webIdXml,
    '</template>',
  ]
    .filter(Boolean)
    .join('\n');
}

/**
 * Serializes `DocumentPropertiesMeta` into Java `properties` XML (`documentproperties.xml`).
 */
export function serializeDocumentPropertiesXml(meta: DocumentPropertiesMeta): string {
  const entries: Array<[string, string]> = [];
  if (meta.verificationUrl) {
    entries.push(['uyapdogrulamakodu', meta.verificationUrl]);
  }
  if (meta.registryCode) {
    entries.push(['uyapsicil', meta.registryCode]);
  }
  if (meta.extras) {
    for (const [k, v] of Object.entries(meta.extras)) {
      entries.push([k, v]);
    }
  }

  const body = entries
    .map(([k, v]) => `<entry key="${escapeXmlAttr(k)}">${escapeXmlText(v)}</entry>`)
    .join('\n');

  return [
    '<?xml version="1.0" encoding="UTF-8" standalone="no"?>',
    '<!DOCTYPE properties SYSTEM "http://java.sun.com/dtd/properties.dtd">',
    '<properties>',
    body,
    '</properties>',
  ]
    .filter(Boolean)
    .join('\n');
}
