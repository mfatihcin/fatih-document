import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FatihDocument } from './fatih-document';
import { parseUdfContentXml } from './udf-parser';

const SAMPLE_UDF_XML = `<?xml version="1.0" encoding="UTF-8" ?>
<template format_id="1.8">
  <content><![CDATA[Üstbilgi
Merhaba Dünya
Güvenli Link
Tehlikeli Link
Hücre 1Hücre 2
Altbilgi]]></content>
  <properties>
    <pageFormat mediaSizeName="5" paperOrientation="2" leftMargin="42.5" rightMargin="42.5" topMargin="42.5" bottomMargin="42.5" />
  </properties>
  <elements resolver="hvl-default">
    <header>
      <paragraph Alignment="1"><content startOffset="0" length="8" /></paragraph>
    </header>
    <paragraph Alignment="0">
      <content startOffset="9" length="13" bold="true" italic="true" underline="true" />
    </paragraph>
    <paragraph>
      <content startOffset="23" length="12" urlLinkData="https://example.com" />
    </paragraph>
    <paragraph>
      <content startOffset="36" length="14" urlLinkData="javascript:alert(1)" />
    </paragraph>
    <table tableName="TestTable" columnCount="2" columnSpans="100,100">
      <row rowName="row1" rowType="headerRow">
        <cell><paragraph><content startOffset="51" length="7" /></paragraph></cell>
        <cell><paragraph><content startOffset="58" length="7" /></paragraph></cell>
      </row>
    </table>
    <footer>
      <paragraph><content startOffset="66" length="8" /></paragraph>
    </footer>
  </elements>
  <styles>
    <style name="hvl-default" family="Times New Roman" size="12" />
  </styles>
</template>`;

describe('FatihDocument', () => {
  let component: FatihDocument;
  let fixture: ComponentFixture<FatihDocument>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [FatihDocument],
    }).compileComponents();

    fixture = TestBed.createComponent(FatihDocument);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create and show empty state when no document is provided', () => {
    expect(component).toBeTruthy();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Belge yüklenmedi.');
  });

  it('renders parsed UDF header, body, table, footer, and page attributes', async () => {
    const model = parseUdfContentXml(SAMPLE_UDF_XML);
    fixture.componentRef.setInput('document', model);
    fixture.detectChanges();
    await fixture.whenStable();

    const el = fixture.nativeElement as HTMLElement;
    const page = el.querySelector('.fd-page');
    expect(page?.getAttribute('data-page-size')).toBe('a4');
    expect(page?.getAttribute('data-orientation')).toBe('landscape');

    expect(el.querySelector('.fd-header')?.textContent).toContain('Üstbilgi');
    expect(el.querySelector('.fd-footer')?.textContent).toContain('Altbilgi');

    const boldRun = el.querySelector('.fd-run[data-bold="true"]');
    expect(boldRun?.textContent?.trim()).toBe('Merhaba Dünya');
    expect(boldRun?.getAttribute('data-italic')).toBe('true');
    expect(boldRun?.getAttribute('data-underline')).toBe('true');

    const links = el.querySelectorAll('a.fd-link');
    expect(links.length).toBe(1);
    expect(links[0].getAttribute('href')).toBe('https://example.com');
    expect(links[0].textContent?.trim()).toBe('Güvenli Link');
    expect(el.textContent).toContain('Tehlikeli Link');

    const cells = el.querySelectorAll('.fd-table-cell');
    expect(cells.length).toBe(2);
    expect(cells[0].textContent?.trim()).toBe('Hücre 1');
    expect(cells[1].textContent?.trim()).toBe('Hücre 2');
  });

  it('renders signature banner and comment rail when provided', async () => {
    const model = parseUdfContentXml(SAMPLE_UDF_XML);
    const withComments = {
      ...model,
      comments: [
        {
          kind: 'comment' as const,
          index: 0,
          type: '1',
          startOffset: 9,
          endOffset: 16,
          author: 'MC',
          blocks: [
            {
              kind: 'paragraph' as const,
              children: [{ kind: 'text' as const, startOffset: 9, length: 7 }],
            },
          ],
        },
      ],
    };

    fixture.componentRef.setInput('document', withComments);
    fixture.componentRef.setInput('signatureInfo', { signed: true, signerName: 'Fatih' });
    fixture.detectChanges();
    await fixture.whenStable();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.fd-signature-banner')?.textContent).toContain(
      'Elektronik İmzalı (Fatih)',
    );
    expect(el.querySelector('.fd-comment-author')?.textContent?.trim()).toBe('MC');
  });

  it('connects EditorToolbar commands to editor-engine when editable', async () => {
    const model = parseUdfContentXml(SAMPLE_UDF_XML);
    fixture.componentRef.setInput('document', model);
    fixture.componentRef.setInput('editable', true);
    fixture.detectChanges();
    await fixture.whenStable();

    const el = fixture.nativeElement as HTMLElement;
    const alignCenterBtn = el.querySelector('button[title="Ortala"]') as HTMLButtonElement;
    alignCenterBtn.click();
    fixture.detectChanges();
    await fixture.whenStable();

    const firstBodyPara = el.querySelector('.fd-body .fd-paragraph');
    expect(firstBodyPara?.getAttribute('data-align')).toBe('center');

    const undoBtn = el.querySelector('button[title="Geri Al"]') as HTMLButtonElement;
    undoBtn.click();
    fixture.detectChanges();
    await fixture.whenStable();

    expect(firstBodyPara?.getAttribute('data-align')).toBe('left');
  });

  it('enables contenteditable on fd-body and emits stateChange on input when editable', async () => {
    const model = parseUdfContentXml(SAMPLE_UDF_XML);
    fixture.componentRef.setInput('document', model);
    fixture.componentRef.setInput('editable', true);
    fixture.detectChanges();
    await fixture.whenStable();

    const emitted: string[] = [];
    component.stateChange.subscribe((s) => emitted.push(s.document.rawText));

    const bodyEl = (fixture.nativeElement as HTMLElement).querySelector('.fd-body') as HTMLElement;
    expect(bodyEl.getAttribute('contenteditable')).toBe('true');

    bodyEl.textContent = 'Yeni Metin';
    bodyEl.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    expect(emitted).toEqual(['Yeni Metin']);
  });
});
