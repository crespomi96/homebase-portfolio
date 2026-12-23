import { DOCUMENT } from '@angular/common';
import { Injectable, computed, effect, inject, signal } from '@angular/core';

export type ThemeMode = 'light' | 'dark';

const THEME_STORAGE_KEY = 'homebase-theme';

/**
 * Signal-based theme service demonstrating modern Angular reactivity:
 * - signal() holds the active theme
 * - computed() derives boolean helper state
 * - effect() syncs DOM attribute & localStorage whenever theme changes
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
    this.theme.update((current) => (current === 'light' ? 'dark' : 'light'));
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
      const prefersDark =
        this.document.defaultView?.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
      return prefersDark ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  }

  private persistTheme(mode: ThemeMode): void {
    try {
      this.document.defaultView?.localStorage.setItem(THEME_STORAGE_KEY, mode);
    } catch {
      // Ignore storage failures in restricted browser environments.
    }
  }
}
