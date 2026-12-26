import { InjectionToken } from '@angular/core';
import { environment } from '../../../environments/environment';

// True on static Firebase Hosting production builds; false in local dev (FastAPI) and unit tests.
export const STATIC_MODE = new InjectionToken<boolean>('STATIC_MODE', {
  providedIn: 'root',
  factory: () => environment.staticMode,
});
