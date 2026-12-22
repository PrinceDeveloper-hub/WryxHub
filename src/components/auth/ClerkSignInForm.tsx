import { useState, type FormEvent } from "react";
import { useSignIn } from "@clerk/react";
import { Eye, EyeOff } from "lucide-react";
import {
  authError,
  authForm,
  fieldGroup,
  fieldInput,
  fieldLabel,
  pwInput,
  pwToggle,
  pwWrap,
  solidButton,
} from "@/lib/ui";
import { usernameLower } from "@/utils/username";

/**
 * Headless Clerk sign-in.
 *
 * Clerk's <SignIn /> prebuilt card is intentionally NOT used: this component
 * keeps the WryxHub form (same fields, tokens and buttons as the offline demo)
 * and drives `useSignIn()` from `@clerk/react` v6 directly. That covers
 * password sign-in, Device Trust (`needs_client_trust`), MFA second factors and
 * the finalize step, all inside our own UI.
 */

type Challenge = "email_code" | "phone_code" | "totp" | "backup_code";

const CHALLENGES: Challenge[] = ["email_code", "phone_code", "totp", "backup_code"];

const challengeCopy: Record<Challenge, { title: string; hint: string; label: string }> = {
  email_code: {
    title: "Check your inbox",
    hint: "We emailed a one-time code to",
    label: "Email code",
  },
  phone_code: {
    title: "Check your messages",
    hint: "We texted a one-time code to",
    label: "SMS code",
  },
  totp: {
    title: "Enter your authenticator code",
    hint: "Open your authenticator app and use the code for",
    label: "Authenticator code",
  },
  backup_code: {
    title: "Use a backup code",
    hint: "Enter one of the backup codes saved for",
    label: "Backup code",
  },
};

const busyButton = `${solidButton} disabled:cursor-progress disabled:opacity-60`;
const quietLink =
  "font-label-lg text-dark-secondary underline-offset-4 hover:underline disabled:opacity-50";

interface ClerkSignInFormProps {
  /** Called once Clerk has an active session for the user. */
  onSuccess?: () => void;
  submitLabel?: string;
}

export function ClerkSignInForm({ onSuccess, submitLabel = "Sign in" }: ClerkSignInFormProps) {
  const { signIn } = useSignIn();
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");
  const [notice, setNotice] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  const [code, setCode] = useState("");

  const identifier = signIn.identifier ?? "";

  function reportError(error: { longMessage?: string; message: string } | null) {
    setFailure(error ? (error.longMessage ?? error.message) : "");
  }

  async function finish() {
    const finalizeResult = await signIn.finalize();
    if (finalizeResult.error) {
      reportError(finalizeResult.error);
      return;
    }
    onSuccess?.();
  }

  /** Sends the code for a second factor, if that factor needs one. */
  async function sendChallenge(strategy: Challenge) {
    const result =
      strategy === "email_code"
        ? await signIn.mfa.sendEmailCode()
        : strategy === "phone_code"
          ? await signIn.mfa.sendPhoneCode()
          : { error: null };
    return result.error ?? null;
  }

  /** Walks the sign-in attempt forward until it needs input or is complete. */
  async function advance() {
    if (signIn.status === "complete") {
      await finish();
      return;
    }

    if (signIn.status === "needs_client_trust" || signIn.status === "needs_second_factor") {
      const offered = signIn.supportedSecondFactors.map((factor) => factor.strategy);
      const candidates = CHALLENGES.filter((strategy) => offered.includes(strategy));
      if (candidates.length === 0) {
        setFailure(
          "This account requires a second factor (security key or passkey) that this demo cannot complete.",
        );
        return;
      }

      // Try the factors in order (email, SMS, authenticator, backup codes). A
      // channel can be unusable (e.g. no SMS provider), so fall through to the
      // next one instead of dead-ending the form.
      setBusy(true);
      let picked: Challenge | null = null;
      let lastError: { longMessage?: string; message: string } | null = null;
      for (const candidate of candidates) {
        const error = await sendChallenge(candidate);
        if (!error) {
          picked = candidate;
          break;
        }
        lastError = error;
      }
      setBusy(false);

      if (!picked) {
        reportError(lastError);
        return;
      }

      setFailure("");
      setChallenge(picked);
      setCode("");
      setNotice("");
      return;
    }

    if (signIn.status === "needs_new_password") {
      setFailure("This account has to set a new password before it can sign in.");
      return;
    }

    if (signIn.status === "needs_first_factor") {
      setFailure(
        signIn.isTransferable
          ? "No account matches that email or username. Create an account first."
          : "This account cannot sign in with a password. Ask an admin to check the Clerk sign-in settings.",
      );
      return;
    }

    setFailure("Sign-in could not be completed. Please try again.");
  }

  async function handleCredentials(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;

    const data = new FormData(event.currentTarget);
    const login = String(data.get("identifier") ?? "").trim();
    const password = String(data.get("password") ?? "");

    setFailure("");
    setNotice("");
    if (!login) {
      setFailure("Enter your email, username or phone number.");
      return;
    }
    if (!password) {
      setFailure("Enter your password.");
      return;
    }

    setBusy(true);
    try {
      // Accept "@gamertag" the same way the main login screen does.
      const identifier =
        login.startsWith("@") ? usernameLower(login) : login.includes("@") ? login.toLowerCase() : login;
      const { error } = await signIn.password({ identifier, password });
      if (error) {
        reportError(error);
        return;
      }
      await advance();
    } catch (err) {
      setFailure(err instanceof Error ? err.message : "Sign-in failed. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function handleCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !challenge) return;

    const trimmed = code.trim();
    if (!trimmed) {
      setFailure("Enter the code you received.");
      return;
    }

    setFailure("");
    setBusy(true);
    try {
      const { error } =
        challenge === "email_code"
          ? await signIn.mfa.verifyEmailCode({ code: trimmed })
          : challenge === "phone_code"
            ? await signIn.mfa.verifyPhoneCode({ code: trimmed })
            : challenge === "totp"
              ? await signIn.mfa.verifyTOTP({ code: trimmed })
              : await signIn.mfa.verifyBackupCode({ code: trimmed });

      if (error) {
        reportError(error);
        return;
      }

      setChallenge(null);
      setCode("");
      await advance();
    } catch (err) {
      setFailure(err instanceof Error ? err.message : "Verification failed. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function resend() {
    if (busy || !challenge) return;
    setFailure("");
    setNotice("");
    setBusy(true);
    const error = await sendChallenge(challenge);
    setBusy(false);
    if (error) reportError(error);
    else setNotice("A new code is on its way.");
  }

  async function restart() {
    if (busy) return;
    await signIn.reset();
    setChallenge(null);
    setCode("");
    setFailure("");
    setNotice("");
  }

  if (challenge) {
    const copy = challengeCopy[challenge];
    return (
      <form className={authForm} onSubmit={handleCode} noValidate>
        <div>
          <h2 className="font-display text-title-lg text-dark-on-surface">{copy.title}</h2>
          <p className="mt-gutter-xs text-body-sm text-dark-on-surface-variant">
            {copy.hint}{" "}
            {identifier && <span className="text-dark-on-surface">{identifier}</span>}.
          </p>
        </div>

        <div className={fieldGroup}>
          <label htmlFor="signin-code" className={fieldLabel}>
            {copy.label}
          </label>
          <input
            className={`${fieldInput} text-center tracking-[0.35em]`}
            id="signin-code"
            name="code"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            placeholder="123456"
            value={code}
            onChange={(event) => setCode(event.target.value)}
          />
        </div>

        {failure && (
          <p className={authError} role="alert">
            {failure}
          </p>
        )}
        {notice && <p className="m-0 text-body-sm text-dark-tertiary">{notice}</p>}

        <button className={busyButton} type="submit" disabled={busy}>
          {busy ? "Verifying…" : "Verify and continue"}
        </button>

        <div className="flex items-center justify-between gap-gutter-md text-body-sm">
          <button type="button" className={quietLink} onClick={() => void resend()} disabled={busy}>
            Resend code
          </button>
          <button type="button" className={quietLink} onClick={() => void restart()} disabled={busy}>
            Use another account
          </button>
        </div>
      </form>
    );
  }

  return (
    <form className={authForm} onSubmit={handleCredentials} noValidate>
      <div className={fieldGroup}>
        <label htmlFor="login-identifier" className={fieldLabel}>
          Email, username or phone
        </label>
        <input
          className={fieldInput}
          id="login-identifier"
          name="identifier"
          type="text"
          autoComplete="username"
          placeholder="you@company.com"
        />
      </div>

      <div className={fieldGroup}>
        <label htmlFor="login-password" className={fieldLabel}>
          Password
        </label>
        <div className={pwWrap}>
          <input
            className={`${fieldInput} ${pwInput}`}
            id="login-password"
            name="password"
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            placeholder="Your password"
          />
          <button
            type="button"
            className={pwToggle}
            onClick={() => setShowPassword((value) => !value)}
            aria-label={showPassword ? "Hide password" : "Show password"}
          >
            {showPassword ? (
              <EyeOff size={16} strokeWidth={1.7} aria-hidden="true" />
            ) : (
              <Eye size={16} strokeWidth={1.7} aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {failure && (
        <p className={authError} role="alert">
          {failure}
        </p>
      )}

      <button className={busyButton} type="submit" disabled={busy}>
        {busy ? "Signing in…" : submitLabel}
      </button>
    </form>
  );
}
