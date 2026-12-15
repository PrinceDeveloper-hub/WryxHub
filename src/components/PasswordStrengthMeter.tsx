import { passwordStrength, type PasswordStrength } from '../utils/passwordStrength';

const FILLED: Record<1 | 2 | 3 | 4, string> = {
  1: 'bg-dark-error',
  2: 'bg-dark-secondary',
  3: 'bg-dark-tertiary',
  4: 'bg-online',
};

const TONE: Record<PasswordStrength['score'], string> = {
  0: 'text-dark-on-surface-variant',
  1: 'text-dark-error',
  2: 'text-dark-secondary',
  3: 'text-dark-tertiary',
  4: 'text-online',
};

interface PasswordStrengthMeterProps {
  password: string;
  className?: string;
  /** Target for the password field's `aria-describedby`. */
  id?: string;
}

/**
 * Four-bar strength signal under a new-password field. Pure presentation over
 * `passwordStrength()`; it renders nothing until the visitor types, so the
 * form does not grow a blank row. The score is a hint, not a gate — the submit
 * handlers enforce `MIN_PASSWORD_LENGTH`.
 */
export function PasswordStrengthMeter({
  password,
  className = '',
  id,
}: PasswordStrengthMeterProps) {
  if (!password) return null;

  const strength = passwordStrength(password);

  return (
    <div id={id} className={`flex flex-col gap-gutter-xs ${className}`.trim()}>
      <div className="flex items-center gap-gutter-sm">
        <div
          role="img"
          aria-label={`Password strength: ${strength.label}`}
          className="grid flex-1 grid-cols-4 gap-1"
        >
          {[1, 2, 3, 4].map((bar) => (
            <span
              key={bar}
              aria-hidden="true"
              className={`h-1.5 rounded-full transition-colors ${
                bar <= strength.score ? FILLED[strength.score as 1 | 2 | 3 | 4] : 'bg-dark-outline-variant/40'
              }`}
            />
          ))}
        </div>
        <span
          aria-live="polite"
          className={`font-label text-label-sm whitespace-nowrap ${TONE[strength.score]}`}
        >
          {strength.label}
        </span>
      </div>
      {strength.suggestions.length > 0 && (
        <p className="font-body text-body-sm text-dark-on-surface-variant">
          {strength.suggestions.join(' ')}
        </p>
      )}
    </div>
  );
}
