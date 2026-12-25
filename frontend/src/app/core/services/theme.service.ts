import { DOCUMENT } from '@angular/common';
import { Injectable, computed, effect, inject, signal } from '@angular/core';

export type ThemeMode = 'light' | 'dark';

const THEME_STORAGE_KEY = 'homebase-theme-v2';

@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly document = inject(DOCUMENT);

  readonly theme = signal<ThemeMode>(this.resolveInitialTheme());
  readonly isDark = computed(() => this.theme() === 'dark');

  constructor() {
    // Runs whenever theme() changes, keeping <html data-theme> and localStorage
    // in sync without needing manual DOM/storage calls in toggle().
    effect(() => {
      const activeTheme = this.theme();
      this.document.documentElement.setAttribute('data-theme', activeTheme);
      this.persistTheme(activeTheme);
    });
  }

  toggle(): void {
    this.theme.update((current) => (current === 'dark' ? 'light' : 'dark'));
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
      // Fall back to dark mode if storage is unavailable.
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
