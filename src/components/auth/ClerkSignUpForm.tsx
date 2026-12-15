import { useState, type FormEvent } from "react";
import { useClerk, useSignUp } from "@clerk/react";
import { Eye, EyeOff } from "lucide-react";
import { PasswordStrengthMeter } from "@/components/PasswordStrengthMeter";
import { MIN_PASSWORD_LENGTH } from "@/utils/passwordStrength";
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

/**
 * Headless Clerk sign-up in the WryxHub form.
 *
 * Clerk's <SignUp /> widget is replaced by `useSignUp()` from
 * `@clerk/react` v6 so the page keeps the project's own fields and styling. The
 * flow is progressive: create the account with username/email/phone/password,
 * then run whichever verifications the instance requires (email code, SMS code)
 * and finalize the session.
 */

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE = /^\+[1-9]\d{6,14}$/;

type VerifyStep = "email" | "phone";

const verifyCopy: Record<VerifyStep, { title: string; hint: string; label: string }> = {
  email: { title: "Verify your email", hint: "We emailed a one-time code to", label: "Email code" },
  phone: { title: "Verify your phone", hint: "We texted a one-time code to", label: "SMS code" },
};

const FIELD_LABELS: Record<string, string> = {
  username: "a username",
  email_address: "an email address",
  phone_number: "a phone number",
  first_name: "a first name",
  last_name: "a last name",
  password: "a password",
  legal_accepted: "the terms",
};

const busyButton = `${solidButton} disabled:cursor-progress disabled:opacity-60`;
const quietLink =
  "font-label-lg text-dark-secondary underline-offset-4 hover:underline disabled:opacity-50";

interface ClerkSignUpFormProps {
  /** Called once Clerk has an active session for the new user. */
  onSuccess: () => void;
}

function normalizePhone(raw: string) {
  const compact = raw.replace(/[^\d+]/g, "");
  return compact.startsWith("+") ? compact : `+${compact}`;
}

export function ClerkSignUpForm({ onSuccess }: ClerkSignUpFormProps) {
  const clerk = useClerk();
  const { signUp } = useSignUp();
  const [step, setStep] = useState<VerifyStep | null>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");
  const [notice, setNotice] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [passwordValue, setPasswordValue] = useState("");
  const [code, setCode] = useState("");

  function reportError(error: { longMessage?: string; message: string } | null) {
    setFailure(error ? (error.longMessage ?? error.message) : "");
  }

  async function sendCode(target: VerifyStep) {
    const result =
      target === "email"
        ? await signUp.verifications.sendEmailCode()
        : await signUp.verifications.sendPhoneCode();
    if (result.error) {
      reportError(result.error);
      return false;
    }
    setCode("");
    setNotice("");
    setStep(target);
    return true;
  }

  /** Moves the sign-up forward: verify what is unverified, then finalize. */
  async function advance() {
    if (signUp.status === "complete") {
      const sessionId = (signUp as { createdSessionId?: string }).createdSessionId;
      if (sessionId) {
        await clerk.setActive({ session: sessionId });
      } else {
        const finalizeResult = await signUp.finalize();
        if (finalizeResult.error) {
          reportError(finalizeResult.error);
          return;
        }
        const { createdSessionId } = finalizeResult as typeof finalizeResult & {
          createdSessionId?: string;
        };
        if (createdSessionId) {
          await clerk.setActive({ session: createdSessionId });
        }
      }
      onSuccess();
      return;
    }

    if (signUp.unverifiedFields.includes("email_address")) {
      await sendCode("email");
      return;
    }

    if (signUp.unverifiedFields.includes("phone_number")) {
      await sendCode("phone");
      return;
    }

    if (signUp.missingFields.length > 0) {
      const missing = signUp.missingFields.map((field) => FIELD_LABELS[field] ?? field);
      setFailure(`Add ${missing.join(", ")} to finish creating your account.`);
      return;
    }

    if (signUp.status === "abandoned") {
      setFailure("This sign-up expired. Start again with a fresh email address.");
      return;
    }

    setFailure("Sign-up needs an extra step that this demo cannot complete.");
  }

  async function handleDetails(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;

    const data = new FormData(event.currentTarget);
    const fullName = String(data.get("fullName") ?? "").trim();
    const username = String(data.get("username") ?? "").trim();
    const emailAddress = String(data.get("email") ?? "").trim();
    const phoneRaw = String(data.get("phone") ?? "").trim();
    const password = String(data.get("password") ?? "");

    setFailure("");
    setNotice("");

    if (fullName.length < 2) {
      setFailure("Enter your full name.");
      return;
    }
    if (username.length < 3) {
      setFailure("Enter a username with at least 3 characters.");
      return;
    }
    if (!EMAIL.test(emailAddress)) {
      setFailure("Enter a valid email address.");
      return;
    }
    const phoneNumber = normalizePhone(phoneRaw);
    if (!PHONE.test(phoneNumber)) {
      setFailure("Enter your phone number in international format, e.g. +1 555 000 1234.");
      return;
    }
    if (password.length < MIN_PASSWORD_LENGTH) {
      setFailure(`Password must be at least ${MIN_PASSWORD_LENGTH} characters.`);
      return;
    }

    const [firstName, ...rest] = fullName.split(/\s+/);
    const lastName = rest.join(" ");

    setBusy(true);
    const { error } = await signUp.password({
      emailAddress,
      password,
      username,
      phoneNumber,
      firstName,
      ...(lastName ? { lastName } : {}),
    });
    if (error) {
      setBusy(false);
      reportError(error);
      return;
    }

    await advance();
    setBusy(false);
  }

  async function handleCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !step) return;

    const trimmed = code.trim();
    if (!trimmed) {
      setFailure("Enter the code you received.");
      return;
    }

    setFailure("");
    setBusy(true);
    const { error } =
      step === "email"
        ? await signUp.verifications.verifyEmailCode({ code: trimmed })
        : await signUp.verifications.verifyPhoneCode({ code: trimmed });

    if (error) {
      setBusy(false);
      reportError(error);
      return;
    }

    setStep(null);
    setCode("");
    await advance();
    setBusy(false);
  }

  async function resend() {
    if (busy || !step) return;
    setFailure("");
    setBusy(true);
    const sent = await sendCode(step);
    setBusy(false);
    if (sent) setNotice("A new code is on its way.");
  }

  if (step) {
    const copy = verifyCopy[step];
    const target = step === "email" ? signUp.emailAddress : signUp.phoneNumber;

    return (
      <form className={authForm} onSubmit={handleCode} noValidate>
        <div>
          <h2 className="font-display text-title-lg text-dark-on-surface">{copy.title}</h2>
          <p className="mt-gutter-xs text-body-sm text-dark-on-surface-variant">
            {copy.hint} {target && <span className="text-dark-on-surface">{target}</span>}.
          </p>
        </div>

        <div className={fieldGroup}>
          <label htmlFor="signup-code" className={fieldLabel}>
            {copy.label}
          </label>
          <input
            className={`${fieldInput} text-center tracking-[0.35em]`}
            id="signup-code"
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
          <button type="button" className={quietLink} onClick={() => setStep(null)} disabled={busy}>
            Edit details
          </button>
        </div>
      </form>
    );
  }

  return (
    <form className={authForm} onSubmit={handleDetails} noValidate>
      <div className={fieldGroup}>
        <label htmlFor="signup-full-name" className={fieldLabel}>
          Full name
        </label>
        <input
          className={fieldInput}
          id="signup-full-name"
          name="fullName"
          type="text"
          autoComplete="name"
          placeholder="Ram Kumar"
        />
      </div>

      <div className={fieldGroup}>
        <label htmlFor="signup-username" className={fieldLabel}>
          Username
        </label>
        <input
          className={fieldInput}
          id="signup-username"
          name="username"
          type="text"
          autoComplete="username"
          placeholder="ram"
        />
      </div>

      <div className={fieldGroup}>
        <label htmlFor="signup-email" className={fieldLabel}>
          Email address
        </label>
        <input
          className={fieldInput}
          id="signup-email"
          name="email"
          type="email"
          autoComplete="email"
          placeholder="you@company.com"
        />
      </div>

      <div className={fieldGroup}>
        <label htmlFor="signup-phone" className={fieldLabel}>
          Phone number
        </label>
        <input
          className={fieldInput}
          id="signup-phone"
          name="phone"
          type="tel"
          autoComplete="tel"
          placeholder="+1 555 000 1234"
        />
      </div>

      <div className={fieldGroup}>
        <label htmlFor="signup-password" className={fieldLabel}>
          Password
        </label>
        <div className={pwWrap}>
          <input
            className={`${fieldInput} ${pwInput}`}
            id="signup-password"
            name="password"
            type={showPassword ? "text" : "password"}
            autoComplete="new-password"
            placeholder={`At least ${MIN_PASSWORD_LENGTH} characters`}
            value={passwordValue}
            onChange={(event) => setPasswordValue(event.target.value)}
            aria-describedby="clerk-password-strength"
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
        <PasswordStrengthMeter
          password={passwordValue}
          id="clerk-password-strength"
          className="mt-1"
        />
        <p className="text-body-sm text-dark-outline">
          Use at least {MIN_PASSWORD_LENGTH} characters. A longer mix of letters, numbers and
          symbols is stronger.
        </p>
      </div>

      {failure && (
        <p className={authError} role="alert">
          {failure}
        </p>
      )}

      <button className={busyButton} type="submit" disabled={busy}>
        {busy ? "Creating account…" : "Create account"}
      </button>
    </form>
  );
}
