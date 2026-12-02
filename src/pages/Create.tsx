import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Eye, EyeOff } from "lucide-react";
import { AuthShell, GoogleButton } from "@/components/AuthShell";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

type Errors = { name?: string; email?: string; password?: string; terms?: string };

function strength(password: string) {
  if (password.length === 0) return 0;
  if (password.length < 8) return 1;
  const variety = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((rule) =>
    rule.test(password),
  ).length;
  return variety >= 3 && password.length >= 12 ? 3 : 2;
}

const STRENGTH_LABEL = ["", "Weak", "Good", "Strong"];

export default function Create() {
  const navigate = useNavigate();
  const [showPassword, setShowPassword] = useState(false);
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState("");

  const score = strength(password);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const form = event.currentTarget;
    const data = new FormData(form);
    const name = String(data.get("name") ?? "").trim();
    const email = String(data.get("email") ?? "").trim();
    const secret = String(data.get("password") ?? "");
    const agreed = data.get("terms") === "on";

    const next: Errors = {};
    if (name.length < 2) next.name = "Tell us what to call you.";
    if (!EMAIL.test(email)) next.email = "Enter a valid email address.";
    if (secret.length < 8) next.password = "Use at least 8 characters.";
    if (!agreed) next.terms = "Please accept the terms to continue.";

    setErrors(next);
    setFailure("");
    if (Object.keys(next).length > 0) return;

    setPending(true);
    try {
      const response = await fetch("/api/auth/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ name, email, password: secret }),
      });

      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      navigate("/");
    } catch {
      setFailure(
        "We couldn't reach the account service, so nothing was saved. Try again shortly.",
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <AuthShell
      eyebrow="Create"
      title={
        <>
          Give your team
          <br />
          one place to meet.
        </>
      }
      sub="Set up a space for conversations, live sessions and the notes that come out of them."
      points={[
        "Rooms for every project and every team",
        "Go live without leaving the conversation",
        "Hal writes the summary and assigns the follow-ups",
      ]}
      kicker="Get started"
      heading="Create your account"
      lead="One account for every room, call and decision your team makes."
      alt={
        <>
          Already have a space? <Link to="/join">Join instead</Link>
        </>
      }
    >
      <GoogleButton />

      <div className="auth-or">
        <span>or</span>
      </div>

      <form className="auth-form" onSubmit={onSubmit} noValidate>
        <div className="field">
          <label htmlFor="create-name">Full name</label>
          <input
            id="create-name"
            name="name"
            type="text"
            autoComplete="name"
            placeholder="Ada Lovelace"
            aria-invalid={Boolean(errors.name)}
            aria-describedby={errors.name ? "create-name-error" : undefined}
          />
          {errors.name && (
            <p className="field-error" id="create-name-error" role="alert">
              {errors.name}
            </p>
          )}
        </div>

        <div className="field">
          <label htmlFor="create-email">Work email</label>
          <input
            id="create-email"
            name="email"
            type="email"
            autoComplete="email"
            placeholder="you@company.com"
            aria-invalid={Boolean(errors.email)}
            aria-describedby={errors.email ? "create-email-error" : undefined}
          />
          {errors.email && (
            <p className="field-error" id="create-email-error" role="alert">
              {errors.email}
            </p>
          )}
        </div>

        <div className="field">
          <label htmlFor="create-password">Password</label>
          <div className="pw-wrap">
            <input
              id="create-password"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              placeholder="At least 8 characters"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              aria-invalid={Boolean(errors.password)}
              aria-describedby={
                errors.password
                  ? "create-password-error"
                  : "create-password-hint"
              }
            />
            <button
              type="button"
              className="pw-toggle"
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

          <div className="pw-meter" data-score={score} aria-hidden="true">
            <i />
            <i />
            <i />
          </div>
          <p className="field-hint" id="create-password-hint">
            {password ? (
              <span data-score={score}>{STRENGTH_LABEL[score]} password</span>
            ) : (
              "Mix letters, numbers and a symbol for a stronger password."
            )}
          </p>
          {errors.password && (
            <p className="field-error" id="create-password-error" role="alert">
              {errors.password}
            </p>
          )}
        </div>

        <label className="agree">
          <input type="checkbox" name="terms" />
          <span>
            I agree to the WryxHub terms and privacy notice.
          </span>
        </label>
        {errors.terms && (
          <p className="field-error" role="alert">
            {errors.terms}
          </p>
        )}

        {failure && (
          <p className="auth-error" role="alert">
            {failure}
          </p>
        )}

        <button className="btn-solid" type="submit" disabled={pending}>
          {pending ? "Creating…" : "Create account"}
        </button>
      </form>
    </AuthShell>
  );
}
