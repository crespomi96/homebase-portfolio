import { Injectable, computed, inject, signal } from '@angular/core';
import type { FirebaseOptions } from 'firebase/app';
import type { User } from 'firebase/auth';
import { PRIMARY_OWNER_EMAIL } from '../config/firebase.config';
import { AuthUserSummary, UserProfile, UserRole } from '../models/auth.models';
import {
  FIREBASE_CONFIG_LOADER,
  FIREBASE_RUNTIME_LOADER,
  FirebaseRuntime,
} from './firebase-runtime';

function normalizeEmail(email: string | null | undefined): string {
  return (email ?? '').trim().toLowerCase();
}

function mapAuthError(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code: unknown }).code)
      : '';
  switch (code) {
    case 'auth/popup-closed-by-user':
      return 'Sign-in window closed before completing authentication.';
    case 'auth/popup-blocked':
      return 'Pop-up was blocked by your browser. Allow pop-ups for this site and try again.';
    case 'auth/operation-not-allowed':
      return 'Google Sign-In is not enabled in Firebase Authentication yet.';
    case 'auth/unauthorized-domain':
      return 'This domain is not authorized for Google Sign-In in Firebase Console.';
    case 'auth/network-request-failed':
      return 'Network issue while contacting Google Sign-In. Please try again.';
    default:
      return 'Unable to sign in right now. Please try again in a moment.';
  }
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly loadConfig = inject(FIREBASE_CONFIG_LOADER);
  private readonly loadRuntime = inject(FIREBASE_RUNTIME_LOADER);

  private configPromise: Promise<FirebaseOptions | null> | null = null;
  private runtimePromise: Promise<FirebaseRuntime | null> | null = null;
  private unsubscribeAuth: (() => void) | null = null;
  private initialized = false;

  readonly user = signal<AuthUserSummary | null>(null);
  readonly profile = signal<UserProfile | null>(null);
  readonly authReady = signal(false);
  readonly signingIn = signal(false);
  readonly authError = signal<string | null>(null);

  readonly firebaseConfigured = signal(false);

  readonly isOwner = computed(() => {
    const current = this.user();
    return (
      current !== null &&
      normalizeEmail(current.email) === PRIMARY_OWNER_EMAIL &&
      current.emailVerified === true
    );
  });

  readonly role = computed<UserRole>(() => {
    const current = this.user();
    if (!current) {
      return 'viewer';
    }
    if (this.isOwner()) {
      return 'admin';
    }
    return this.profile()?.role === 'admin' ? 'admin' : 'viewer';
  });

  readonly isAdmin = computed(() => this.user() !== null && this.role() === 'admin');

  constructor() {
    void this.ensureInitialized();
  }

  private async resolveOptions(): Promise<FirebaseOptions | null> {
    if (!this.configPromise) {
      this.configPromise = this.loadConfig().then(
        (options) => {
          this.firebaseConfigured.set(options !== null);
          return options;
        },
        () => {
          this.firebaseConfigured.set(false);
          return null;
        },
      );
    }
    return this.configPromise;
  }

  async ensureRuntime(): Promise<FirebaseRuntime | null> {
    if (!this.runtimePromise) {
      this.runtimePromise = this.resolveOptions().then((options) =>
        options ? this.loadRuntime(options) : null,
      );
    }
    return this.runtimePromise;
  }

  async ensureInitialized(): Promise<void> {
    if (this.initialized) {
      return;
    }
    this.initialized = true;

    try {
      const options = await this.resolveOptions();
      if (!options) {
        this.authReady.set(true);
        return;
      }

      const [runtime, authSdk] = await Promise.all([this.ensureRuntime(), import('firebase/auth')]);
      if (!runtime) {
        this.authReady.set(true);
        return;
      }
      this.unsubscribeAuth = authSdk.onAuthStateChanged(runtime.auth, (firebaseUser) => {
        if (!firebaseUser) {
          this.user.set(null);
          this.profile.set(null);
          this.authReady.set(true);
          return;
        }
        const summary = this.toUserSummary(firebaseUser);
        this.user.set(summary);
        void this.syncUserProfile(runtime, firebaseUser, summary).finally(() => {
          this.authReady.set(true);
        });
      });
    } catch {
      this.authError.set('Unable to initialize authentication right now.');
      this.authReady.set(true);
    }
  }

  async signInWithGoogle(): Promise<void> {
    this.authError.set(null);
    this.signingIn.set(true);
    try {
      const options = await this.resolveOptions();
      if (!options) {
        this.authError.set('Google Sign-In is unavailable while Firebase is unconfigured.');
        return;
      }

      const [runtime, authSdk] = await Promise.all([this.ensureRuntime(), import('firebase/auth')]);
      if (!runtime) {
        this.authError.set('Google Sign-In is unavailable while Firebase is unconfigured.');
        return;
      }
      const provider = new authSdk.GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      const credential = await authSdk.signInWithPopup(runtime.auth, provider);
      const summary = this.toUserSummary(credential.user);
      this.user.set(summary);
      await this.syncUserProfile(runtime, credential.user, summary);
    } catch (error) {
      this.authError.set(mapAuthError(error));
    } finally {
      this.signingIn.set(false);
    }
  }

  async signOut(): Promise<void> {
    this.authError.set(null);
    try {
      const runtime = await this.ensureRuntime();
      if (runtime) {
        const authSdk = await import('firebase/auth');
        await authSdk.signOut(runtime.auth);
      }
    } catch {
      this.authError.set('Could not sign out cleanly. Please refresh the page.');
    } finally {
      this.user.set(null);
      this.profile.set(null);
    }
  }

  clearError(): void {
    this.authError.set(null);
  }

  ngOnDestroy(): void {
    this.unsubscribeAuth?.();
  }

  private toUserSummary(firebaseUser: User): AuthUserSummary {
    const email = firebaseUser.email ?? '';
    const fallbackName = email.includes('@') ? email.split('@')[0] : 'Portfolio Visitor';
    return {
      uid: firebaseUser.uid,
      email,
      emailVerified: firebaseUser.emailVerified === true,
      displayName: (firebaseUser.displayName ?? '').trim() || fallbackName,
      photoURL: firebaseUser.photoURL ?? null,
    };
  }

  private sanitizePhotoUrl(url: string | null | undefined): string | null {
    const trimmed = (url ?? '').trim();
    if (!trimmed || !trimmed.startsWith('https://')) {
      return null;
    }
    return trimmed.slice(0, 500);
  }

  private async syncUserProfile(
    runtime: FirebaseRuntime,
    firebaseUser: User,
    summary: AuthUserSummary,
  ): Promise<void> {
    const firestoreSdk = await import('firebase/firestore');
    const now = new Date().toISOString();
    const userRef = firestoreSdk.doc(runtime.db, 'users', firebaseUser.uid);
    const safeDisplayName = summary.displayName.slice(0, 100);
    const safeEmail = summary.email.slice(0, 254);
    const safePhotoURL = this.sanitizePhotoUrl(summary.photoURL);

    try {
      const snap = await firestoreSdk.getDoc(userRef);
      if (!snap.exists()) {
        // Only the verified primary owner email may initialize as admin; everyone else starts as viewer.
        const isVerifiedOwner =
          normalizeEmail(summary.email) === PRIMARY_OWNER_EMAIL && summary.emailVerified === true;
        const created: UserProfile = {
          uid: summary.uid.slice(0, 128),
          displayName: safeDisplayName,
          email: safeEmail,
          photoURL: safePhotoURL,
          role: isVerifiedOwner ? 'admin' : 'viewer',
          createdAt: now,
          lastLoginAt: now,
        };
        await firestoreSdk.setDoc(userRef, created);
        this.profile.set(created);
        return;
      }

      const data = snap.data() as Partial<UserProfile>;
      // Never touch role or email during login updates so firestore.rules immutability passes.
      await firestoreSdk.updateDoc(userRef, {
        displayName: safeDisplayName,
        photoURL: safePhotoURL,
        lastLoginAt: now,
      });
      this.profile.set({
        uid: summary.uid.slice(0, 128),
        displayName: safeDisplayName,
        email: typeof data.email === 'string' ? data.email : safeEmail,
        photoURL: safePhotoURL,
        role: data.role === 'admin' ? 'admin' : 'viewer',
        createdAt: typeof data.createdAt === 'string' ? data.createdAt : now,
        lastLoginAt: now,
      });
    } catch {
      // Keep UI usable even if Firestore profile sync fails (e.g., offline or rules pending deploy).
      const fallbackRole: UserRole =
        normalizeEmail(summary.email) === PRIMARY_OWNER_EMAIL && summary.emailVerified
          ? 'admin'
          : 'viewer';
      this.profile.set({
        uid: summary.uid.slice(0, 128),
        displayName: safeDisplayName,
        email: safeEmail,
        photoURL: safePhotoURL,
        role: fallbackRole,
        createdAt: now,
        lastLoginAt: now,
      });
    }
  }
}
