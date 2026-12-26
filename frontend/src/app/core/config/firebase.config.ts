import { FirebaseOptions } from 'firebase/app';

export const PRIMARY_OWNER_EMAIL = 'michaelcrespo16@gmail.com';
export const FIREBASE_INIT_JSON_URL = '/__/firebase/init.json';

interface GlobalWithFirebaseOverride {
  __HOMEBASE_FIREBASE_CONFIG__?: FirebaseOptions | null;
}

function isValidFirebaseOptions(value: unknown): value is FirebaseOptions {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate['apiKey'] === 'string' &&
    candidate['apiKey'].trim().length > 0 &&
    typeof candidate['projectId'] === 'string' &&
    candidate['projectId'].trim().length > 0
  );
}

// Loads Firebase Web App config at runtime from Firebase Hosting (/__/firebase/init.json)
// so no AIza... API key literal is ever committed to git.
export async function loadFirebaseHostingConfig(): Promise<FirebaseOptions | null> {
  const override = (globalThis as GlobalWithFirebaseOverride).__HOMEBASE_FIREBASE_CONFIG__;
  if (override !== undefined) {
    return isValidFirebaseOptions(override) ? override : null;
  }

  if (typeof fetch !== 'function') {
    return null;
  }

  try {
    const response = await fetch(FIREBASE_INIT_JSON_URL, { cache: 'no-store' });
    if (!response.ok) {
      return null;
    }
    const contentType = response.headers.get('content-type') ?? '';
    if (!contentType.toLowerCase().includes('json')) {
      return null;
    }
    const payload: unknown = await response.json();
    return isValidFirebaseOptions(payload) ? payload : null;
  } catch {
    return null;
  }
}
