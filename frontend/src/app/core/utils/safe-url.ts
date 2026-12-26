// Rejects javascript:, data:, vbscript:, and protocol-relative // URLs.
export function isInternalAppRoute(url: string): boolean {
  const trimmed = url.trim();
  return /^\/(?![/\\])[^\s]*$/.test(trimmed);
}

export function isSafeExternalUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!/^https?:\/\/[^\s]+$/i.test(trimmed)) {
    return false;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export type SafeLinkTarget =
  | { mode: 'internal'; target: string }
  | { mode: 'external'; target: string }
  | { mode: 'blocked'; target: '' };

export function classifyProjectLink(url: string): SafeLinkTarget {
  const trimmed = url.trim();
  if (isInternalAppRoute(trimmed)) {
    return { mode: 'internal', target: trimmed };
  }
  if (isSafeExternalUrl(trimmed)) {
    return { mode: 'external', target: trimmed };
  }
  return { mode: 'blocked', target: '' };
}
