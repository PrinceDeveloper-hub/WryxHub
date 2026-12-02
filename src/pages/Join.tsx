import { useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Eye, EyeOff } from "lucide-react";
import { AuthShell, GoogleButton } from "@/components/AuthShell";
import { signIn } from "@/lib/session";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

type Errors = { email?: string; password?: string };

export default function Join() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState("");

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const data = new FormData(event.currentTarget);
    const email = String(data.get("email") ?? "").trim();
    const password = String(data.get("password") ?? "");

    const next: Errors = {};
    if (!EMAIL.test(email)) next.email = "Enter a valid email address.";
    if (password.length < 8) next.password = "Use at least 8 characters.";

    setErrors(next);
    setFailure("");
    if (Object.keys(next).length > 0) return;

    // Temporary local admin sign-in; everything else still needs the API.
    if (signIn(email, password)) {
      const next = params.get("next");
      navigate(next && next.startsWith("/") ? next : "/admin", {
        replace: true,
      });
      return;
    }

    setPending(true);
    try {
      const response = await fetch("/api/auth/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ email, password }),
      });

      // A dev server can answer unknown routes with the app shell, so a 200
      // alone is not proof of a session. Require a JSON session payload.
      const type = response.headers.get("content-type") ?? "";
      if (!response.ok || !type.includes("application/json")) {
        throw new Error(`HTTP ${response.status}`);
      }
      const payload: { user?: { email?: string } } | null = await response.json();
      if (!payload?.user?.email) throw new Error("No session returned");

      navigate("/", { replace: true });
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
      eyebrow="Live now"
      title={
        <>
          Join the conversation,
          <br />
          not another app.
        </>
      }
      sub="Talk, share and decide in one room — with Hal keeping the record while you do."
      points={[
        "Audio and video inside the conversation",
        "Notes and decisions saved with the thread",
        "One search across every room you belong to",
      ]}
      kicker="Welcome back"
      heading="Join your rooms"
      lead="Sign in with your work email to pick up where your team left off."
      alt={
        <>
          New to WryxHub? <Link to="/create">Create an account</Link>
        </>
      }
    >
      <GoogleButton />

      <div className="auth-or">
        <span>or</span>
      </div>

      <form className="auth-form" onSubmit={onSubmit} noValidate>
        <div className="field">
          <label htmlFor="join-email">Work email</label>
          <input
            id="join-email"
            name="email"
            type="email"
            autoComplete="email"
            placeholder="you@company.com"
            aria-invalid={Boolean(errors.email)}
            aria-describedby={errors.email ? "join-email-error" : undefined}
          />
          {errors.email && (
            <p className="field-error" id="join-email-error" role="alert">
              {errors.email}
            </p>
          )}
        </div>

        <div className="field">
          <label htmlFor="join-password">Password</label>
          <div className="pw-wrap">
            <input
              id="join-password"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              placeholder="Your password"
              aria-invalid={Boolean(errors.password)}
              aria-describedby={
                errors.password ? "join-password-error" : undefined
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
          {errors.password && (
            <p className="field-error" id="join-password-error" role="alert">
              {errors.password}
            </p>
          )}
        </div>

        {failure && (
          <p className="auth-error" role="alert">
            {failure}
          </p>
        )}

        <button className="btn-solid" type="submit" disabled={pending}>
          {pending ? "Joining…" : "Join"}
        </button>
      </form>
    </AuthShell>
  );
}
