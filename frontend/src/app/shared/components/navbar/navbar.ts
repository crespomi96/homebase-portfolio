import { Component, computed, ElementRef, inject, signal } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { ThemeService } from '../../../core/services/theme.service';
import { BrandLogo } from '../brand-logo/brand-logo';

@Component({
  selector: 'app-navbar',
  imports: [RouterLink, RouterLinkActive, BrandLogo],
  templateUrl: './navbar.html',
  styleUrl: './navbar.css',
  host: {
    '(document:click)': 'onDocumentClick($event)',
    '(document:keydown.escape)': 'closePopover()',
  },
})
export class Navbar {
  private readonly hostRef = inject(ElementRef<HTMLElement>);

  protected readonly themeService = inject(ThemeService);
  protected readonly auth = inject(AuthService);

  protected readonly popoverOpen = signal(false);

  protected readonly userInitial = computed(() => {
    const name = this.auth.user()?.displayName ?? this.auth.user()?.email ?? '';
    return name.trim().charAt(0).toUpperCase() || 'U';
  });

  protected readonly roleLabel = computed(() => (this.auth.isAdmin() ? 'Admin' : 'Viewer'));

  protected togglePopover(): void {
    this.popoverOpen.update((open) => !open);
  }

  protected closePopover(): void {
    this.popoverOpen.set(false);
    this.auth.clearError();
  }

  protected async onSignInClick(): Promise<void> {
    if (!this.auth.firebaseConfigured()) {
      this.popoverOpen.update((open) => !open);
      return;
    }
    await this.auth.signInWithGoogle();
    if (this.auth.authError()) {
      this.popoverOpen.set(true);
    }
  }

  protected async onSignOutClick(): Promise<void> {
    this.popoverOpen.set(false);
    await this.auth.signOut();
  }

  protected onDocumentClick(event: MouseEvent): void {
    if (!this.popoverOpen()) {
      return;
    }
    const target = event.target as Node | null;
    if (target && !this.hostRef.nativeElement.contains(target)) {
      this.popoverOpen.set(false);
    }
  }
}
