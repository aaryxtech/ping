const MAX_PHOTO_URL_LENGTH = 500;

/**
 * Validates and normalizes external image URLs to strict https:// URLs.
 * Returns an empty string for any invalid, oversized, or non-https value.
 */
export function sanitizeHttpsUrl(rawUrl: string | null | undefined): string {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > MAX_PHOTO_URL_LENGTH) return '';

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return '';
    const href = parsed.toString();
    return href.length <= MAX_PHOTO_URL_LENGTH ? href : '';
  } catch {
    return '';
  }
}
