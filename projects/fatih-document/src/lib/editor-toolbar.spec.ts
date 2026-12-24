import { ComponentFixture, TestBed } from '@angular/core/testing';
import { EditorToolbar, ToolbarCommandId } from './editor-toolbar';

describe('EditorToolbar', () => {
  let fixture: ComponentFixture<EditorToolbar>;
  let component: EditorToolbar;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [EditorToolbar],
    }).compileComponents();

    fixture = TestBed.createComponent(EditorToolbar);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('renders UYAP-style QAT, Ribbon tabs, and ruler', () => {
    const el = fixture.nativeElement as HTMLElement;
    const tabs = Array.from(el.querySelectorAll('.fd-ribbon-tab')).map((b) =>
      b.textContent?.trim(),
    );
    expect(tabs).toEqual(['Giriş', 'Ekle', 'Sayfa Düzeni', 'Görünüm']);
    expect(el.querySelector('.fd-qat-row')).toBeTruthy();
    expect(el.querySelector('.fd-ruler')).toBeTruthy();
  });

  it('emits toolbar commands when buttons are clicked', () => {
    const emitted: ToolbarCommandId[] = [];
    component.command.subscribe((cmd) => emitted.push(cmd));

    const el = fixture.nativeElement as HTMLElement;
    const boldBtn = el.querySelector('.fd-tool-btn--bold') as HTMLButtonElement;
    boldBtn.click();

    expect(emitted).toEqual(['bold']);
  });
});
