import { TestBed } from '@angular/core/testing';
import { BrandLogo } from './brand-logo';

describe('BrandLogo', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [BrandLogo],
    }).compileComponents();
  });

  it('renders the solid Raised Crest SVG as decorative by default', () => {
    const fixture = TestBed.createComponent(BrandLogo);
    fixture.detectChanges();

    const svg = fixture.nativeElement.querySelector('svg.brand-logo-svg') as SVGElement | null;
    expect(svg).toBeTruthy();
    expect(svg?.classList.contains('is-solid')).toBe(true);
    expect(svg?.getAttribute('aria-hidden')).toBe('true');
    expect(svg?.querySelector('rect.logo-bg')).toBeTruthy();
    expect(svg?.querySelector('rect.logo-accent')).toBeTruthy();
  });

  it('supports soft and plain variants and non-decorative accessible labels', () => {
    const fixture = TestBed.createComponent(BrandLogo);
    fixture.componentRef.setInput('variant', 'plain');
    fixture.componentRef.setInput('decorative', false);
    fixture.componentRef.setInput('label', 'MC Personal Crest');
    fixture.detectChanges();

    const svg = fixture.nativeElement.querySelector('svg.brand-logo-svg') as SVGElement;
    expect(svg.classList.contains('is-plain')).toBe(true);
    expect(svg.querySelector('rect.logo-bg')).toBeNull();
    expect(svg.getAttribute('aria-hidden')).toBeNull();
    expect(svg.getAttribute('role')).toBe('img');
    expect(svg.getAttribute('aria-label')).toBe('MC Personal Crest');
  });
});
