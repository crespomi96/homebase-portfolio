import { Component, input } from '@angular/core';

export type BrandLogoVariant = 'solid' | 'soft' | 'plain';

@Component({
  selector: 'app-brand-logo',
  standalone: true,
  template: `
    <svg
      class="brand-logo-svg"
      [class.is-solid]="variant() === 'solid'"
      [class.is-soft]="variant() === 'soft'"
      [class.is-plain]="variant() === 'plain'"
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      [attr.aria-hidden]="decorative() ? 'true' : null"
      [attr.role]="decorative() ? null : 'img'"
      [attr.aria-label]="decorative() ? null : label()"
      focusable="false"
    >
      @if (variant() !== 'plain') {
        <rect class="logo-bg" width="64" height="64" rx="14" />
      }
      <!-- Tall JSON curly braces -->
      <path
        class="logo-brace"
        d="M12.6 8.5C10.0 8.5 9.2 10.4 9.2 13.8V26.7C9.2 29.6 8.1 31.3 6.0 32C8.1 32.7 9.2 34.4 9.2 37.3V50.2C9.2 53.6 10.0 55.5 12.6 55.5"
        stroke-width="2.65"
        stroke-linecap="round"
      />
      <path
        class="logo-brace"
        d="M51.4 8.5C54.0 8.5 54.8 10.4 54.8 13.8V26.7C54.8 29.6 55.9 31.3 58.0 32C55.9 32.7 54.8 34.4 54.8 37.3V50.2C54.8 53.6 54.0 55.5 51.4 55.5"
        stroke-width="2.65"
        stroke-linecap="round"
      />
      <!-- Elongated editorial serif M (top-right serif trimmed flush for clean raised-c weld) -->
      <path
        class="logo-ink"
        d="M14.6 14.0H20.2L24.9 34.8L29.6 14.0H33.6V48.15H35.1V50.0H28.3V48.15H29.8V21.8L24.4 42.8H23.2L18.75 22.0V48.15H20.5V50.0H14.6V48.15H16.2V15.85H14.6V14.0Z"
      />
      <!-- Raised editorial lowercase c welded tangentially to M's upper-right stem -->
      <path
        class="logo-ink"
        d="M47.4 22.4C46.1 22.4 45.2 21.5 45.2 20.4C45.2 19.6 45.5 19.0 45.9 18.7C45.0 18.0 43.9 17.7 42.5 17.7C39.3 17.7 37.4 21.1 37.4 27.0C37.4 32.9 39.7 36.1 43.0 36.1C44.9 36.1 46.3 35.1 47.4 33.3L48.5 34.2C47.0 36.9 44.7 38.2 41.9 38.2C36.8 38.2 33.0 33.8 33.0 27.1C33.0 20.5 36.8 15.8 42.4 15.8C45.5 15.8 47.8 17.4 48.2 20.0C48.4 21.4 48.1 22.4 47.4 22.4Z"
      />
      <!-- Terracotta baseline editorial rule locked flush to y=50.0 -->
      <rect class="logo-accent" x="36.8" y="46.3" width="11.4" height="3.7" rx="0.9" />
    </svg>
  `,
  styleUrl: './brand-logo.css',
})
export class BrandLogo {
  readonly variant = input<BrandLogoVariant>('solid');
  readonly decorative = input(true);
  readonly label = input('MC monogram logo');
}
