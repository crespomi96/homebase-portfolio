import { InjectionToken } from '@angular/core';
import type { FirebaseApp, FirebaseOptions } from 'firebase/app';
import type { Auth } from 'firebase/auth';
import type { Firestore } from 'firebase/firestore';
import { loadFirebaseHostingConfig } from '../config/firebase.config';

export interface FirebaseRuntime {
  app: FirebaseApp;
  auth: Auth;
  db: Firestore;
}

export type FirebaseConfigLoader = () => Promise<FirebaseOptions | null>;

export const FIREBASE_CONFIG_LOADER = new InjectionToken<FirebaseConfigLoader>(
  'FIREBASE_CONFIG_LOADER',
  {
    providedIn: 'root',
    factory: () => loadFirebaseHostingConfig,
  },
);

export type FirebaseRuntimeLoader = (config: FirebaseOptions) => Promise<FirebaseRuntime>;

// Lazy dynamic imports keep Firebase Auth/Firestore out of the initial JS bundle.
export const FIREBASE_RUNTIME_LOADER = new InjectionToken<FirebaseRuntimeLoader>(
  'FIREBASE_RUNTIME_LOADER',
  {
    providedIn: 'root',
    factory: () => async (config: FirebaseOptions) => {
      const [{ getApps, initializeApp }, { getAuth }, { getFirestore }] = await Promise.all([
        import('firebase/app'),
        import('firebase/auth'),
        import('firebase/firestore'),
      ]);
      const app = getApps().length > 0 ? getApps()[0] : initializeApp(config);
      return {
        app,
        auth: getAuth(app),
        db: getFirestore(app),
      };
    },
  },
);
