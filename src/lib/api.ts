const BACKEND_URL_STORAGE_KEY = 'nexus_backend_url';

function normalizeBaseUrl(raw?: string | null): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return '';
    return parsed.origin + parsed.pathname.replace(/\/+$/, '');
  } catch {
    return '';
  }
}

export function getConfiguredBackendUrl(): string {
  try {
    const fromStorage = normalizeBaseUrl(localStorage.getItem(BACKEND_URL_STORAGE_KEY));
    if (fromStorage) return fromStorage;
  } catch {
    // ignore storage errors
  }
  const fromEnv = normalizeBaseUrl((import.meta as any).env?.VITE_API_BASE_URL);
  return fromEnv;
}

export function setConfiguredBackendUrl(rawUrl: string): string {
  const normalized = normalizeBaseUrl(rawUrl);
  try {
    if (normalized) {
      localStorage.setItem(BACKEND_URL_STORAGE_KEY, normalized);
    } else {
      localStorage.removeItem(BACKEND_URL_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors
  }
  return normalized;
}

export function buildApiUrl(path: string): string {
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  const base = getConfiguredBackendUrl();
  if (!base) return cleanPath;
  if (typeof window !== 'undefined' && base === window.location.origin) {
    return cleanPath;
  }
  return `${base}${cleanPath}`;
}

export function getApiCandidates(path: string): string[] {
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  const primary = buildApiUrl(cleanPath);
  if (primary === cleanPath) return [cleanPath];
  return [primary, cleanPath];
}

export function isHtmlResponse(contentType: string, bodyText: string): boolean {
  const ct = (contentType || '').toLowerCase();
  if (ct.includes('text/html') || ct.includes('application/xhtml')) return true;
  const trimmed = (bodyText || '').trim().slice(0, 120).toLowerCase();
  return trimmed.startsWith('<!doctype') || trimmed.startsWith('<html');
}
