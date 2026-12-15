/**
 * Password rules shared by both auth modes.
 *
 * Clerk's instance minimum is 8 characters (its `/v1/environment` reports
 * `user_settings.password_settings.min_length: 8`) and the on-device store uses
 * the same number, so the form, the local store and Clerk cannot disagree.
 * This module is pure logic so it can be unit-tested under `node:test`.
 */

export const MIN_PASSWORD_LENGTH = 8;

export type PasswordStrengthLabel = 'Too short' | 'Weak' | 'Fair' | 'Good' | 'Strong';

export type PasswordStrength = {
  /** 0 = too short, 4 = strong; also the number of filled meter bars. */
  score: 0 | 1 | 2 | 3 | 4;
  label: PasswordStrengthLabel;
  /** 0-100, used for the meter width. */
  percent: number;
  meetsMinimum: boolean;
  /** At most two short tips, so the sign-up form stays quiet. */
  suggestions: string[];
};

const LABELS: Record<PasswordStrength['score'], PasswordStrengthLabel> = {
  0: 'Too short',
  1: 'Weak',
  2: 'Fair',
  3: 'Good',
  4: 'Strong',
};

/** Passwords that show up at the top of every breach list. */
const COMMON_PASSWORDS = new Set([
  '12345678',
  '123456789',
  '1234567890',
  'password',
  'password1',
  'password123',
  'passw0rd',
  'p@ssw0rd',
  'qwertyui',
  'qwerty123',
  'iloveyou',
  'admin123',
  'letmein',
  'welcome',
  'welcome1',
  'monkey123',
  'dragon123',
  'football',
  'baseball',
  'sunshine',
  'princess',
  'superman',
  'trustno1',
  'abc12345',
  'wryxhub',
  'wryxhub1',
  'wryxhub123',
]);

const REPEATED = /^(.)\1+$/;
const SEQUENTIAL =
  /(?:0123|1234|2345|3456|4567|5678|6789|abcd|bcde|cdef|defg|efgh|qwer|wert|erty|asdf|sdfg|dfgh|zxcv|xcvb)/i;

/** Counts the character classes in use: lower, upper, digit, symbol. */
export function passwordCharacterClasses(password: string): number {
  let used = 0;
  if (/[a-z]/.test(password)) used += 1;
  if (/[A-Z]/.test(password)) used += 1;
  if (/[0-9]/.test(password)) used += 1;
  if (/[^A-Za-z0-9]/.test(password)) used += 1;
  return used;
}

/**
 * Scores a password from 0 (too short) to 4 (strong). Length carries the most
 * weight, character variety adds to it, and obvious patterns cap the result.
 */
export function passwordStrength(password: string): PasswordStrength {
  const length = password.length;
  const classes = passwordCharacterClasses(password);
  const lowered = password.toLowerCase();
  const common = COMMON_PASSWORDS.has(lowered);
  const repeated = length > 2 && REPEATED.test(password);
  const sequential = SEQUENTIAL.test(password);

  let score = 0;
  if (length >= MIN_PASSWORD_LENGTH) {
    score = 1;
    if (length >= 12) score += 1;
    if (length >= 16) score += 1;
    if (classes >= 2) score += 1;
    if (classes >= 3) score += 1;
    if (classes >= 4 && length >= 12) score += 1;
    if (common || repeated) score = 1;
    else if (sequential) score = Math.min(score, 2);
  }

  const clamped = Math.max(0, Math.min(4, score)) as PasswordStrength['score'];
  const tooShort = length < MIN_PASSWORD_LENGTH;

  const suggestions: string[] = [];
  if (length === 0) {
    suggestions.push(`Use at least ${MIN_PASSWORD_LENGTH} characters.`);
  } else if (tooShort) {
    const missing = MIN_PASSWORD_LENGTH - length;
    suggestions.push(`Add ${missing} more character${missing === 1 ? '' : 's'}.`);
  }
  // Variety tips only matter once the password is long enough to be accepted.
  if (!tooShort && classes < 2) {
    suggestions.push('Mix letters with numbers or symbols.');
  } else if (!tooShort && classes < 3 && clamped < 4) {
    suggestions.push('Add a capital letter or a symbol.');
  }
  if (common) suggestions.push('This is a common password; pick something else.');
  if (repeated) suggestions.push('Avoid repeating the same character.');
  if (sequential) suggestions.push('Avoid alphabet or keyboard runs.');

  return {
    score: clamped,
    label: LABELS[clamped],
    percent: (clamped / 4) * 100,
    meetsMinimum: length >= MIN_PASSWORD_LENGTH,
    suggestions: suggestions.slice(0, 2),
  };
}
