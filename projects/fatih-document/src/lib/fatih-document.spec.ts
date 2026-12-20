import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FatihDocument } from './fatih-document';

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

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
