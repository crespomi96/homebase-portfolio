import { DOCUMENT } from '@angular/common';
import { Injectable, computed, effect, inject, signal } from '@angular/core';

export type ThemeMode = 'light' | 'dark';

const THEME_STORAGE_KEY = 'homebase-theme-v2';

/**
 * Signal-based theme service managing Leonida Dusk (dark default) and
 * Miami Daylight (light) modes with automatic DOM and localStorage sync.
 */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly document = inject(DOCUMENT);

  readonly theme = signal<ThemeMode>(this.resolveInitialTheme());
  readonly isDark = computed(() => this.theme() === 'dark');

  constructor() {
    effect(() => {
      const activeTheme = this.theme();
      this.document.documentElement.setAttribute('data-theme', activeTheme);
      this.persistTheme(activeTheme);
    });
  }

  toggle(): void {
    this.theme.update((current) => (current === 'dark' ? 'light' : 'dark'));
  }

  setTheme(mode: ThemeMode): void {
    this.theme.set(mode);
  }

  private resolveInitialTheme(): ThemeMode {
    const domAttr = this.document.documentElement.getAttribute('data-theme');
    if (domAttr === 'light' || domAttr === 'dark') {
      return domAttr;
    }

    try {
      const stored = this.document.defaultView?.localStorage.getItem(THEME_STORAGE_KEY);
      if (stored === 'light' || stored === 'dark') {
        return stored;
      }
    } catch {
      // Fall back to default Dusk mode below.
    }

    return 'dark';
  }

  private persistTheme(mode: ThemeMode): void {
    try {
      this.document.defaultView?.localStorage.setItem(THEME_STORAGE_KEY, mode);
    } catch {
      // Ignore storage failures in restricted browser environments.
    }
  }
}
