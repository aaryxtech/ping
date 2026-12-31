export const USERNAME_MIN_LENGTH = 3;
export const USERNAME_MAX_LENGTH = 20;
export const USERNAME_PATTERN = /^[a-zA-Z0-9_]+$/;
export const USERNAME_LOWER_PATTERN = /^[a-z0-9_]+$/;

export interface UsernameValidationResult {
  valid: boolean;
  normalized: string;
  error: string | null;
}

export function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase();
}

export function validateUsername(raw: string): UsernameValidationResult {
  const trimmed = raw.trim();
  const normalized = trimmed.toLowerCase();

  if (trimmed.length === 0) {
    return { valid: false, normalized: '', error: null };
  }

  if (trimmed.includes(' ')) {
    return {
      valid: false,
      normalized,
      error: 'Only letters, numbers and underscores are allowed.',
    };
  }

  if (trimmed.length < USERNAME_MIN_LENGTH || trimmed.length > USERNAME_MAX_LENGTH) {
    return {
      valid: false,
      normalized,
      error: 'Username must contain 3–20 characters.',
    };
  }

  if (!USERNAME_PATTERN.test(trimmed)) {
    return {
      valid: false,
      normalized,
      error: 'Only letters, numbers and underscores are allowed.',
    };
  }

  return { valid: true, normalized, error: null };
}
