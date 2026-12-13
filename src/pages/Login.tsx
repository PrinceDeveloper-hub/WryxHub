import { useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Eye, EyeOff } from "lucide-react";
import { AuthShell, GoogleButton } from "@/components/AuthShell";
import { signIn } from "@/lib/session";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

type Errors = { email?: string; password?: string };

export default function Login() {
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
    if (password.length < 1) next.password = "Enter your password.";

    setErrors(next);
    setFailure("");
    if (Object.keys(next).length > 0) return;

    // Local sign-in for demo credentials
    const session = signIn(email, password);
    if (session) {
      const nextPath = params.get("next");
      const fallback = session.role === "admin" ? "/admin" : "/app";
      const redirectTo = nextPath && nextPath.startsWith("/") ? nextPath : fallback;
      navigate(redirectTo, { replace: true });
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
          Welcome back to
          <br />
          WryxHub.
        </>
      }
      sub="Sign in to access your rooms, messages and meetings."
      points={[
        "All your conversations in one place",
        "Audio, video and screen sharing built in",
        "Search across every room you belong to",
      ]}
      kicker="Welcome back"
      heading="Sign in to your account"
      lead="Use your work email to pick up where your team left off."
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
          <label htmlFor="login-email">Work email</label>
          <input
            id="login-email"
            name="email"
            type="email"
            autoComplete="email"
            placeholder="you@company.com"
            aria-invalid={Boolean(errors.email)}
            aria-describedby={errors.email ? "login-email-error" : undefined}
          />
          {errors.email && (
            <p className="field-error" id="login-email-error" role="alert">
              {errors.email}
            </p>
          )}
        </div>

        <div className="field">
          <label htmlFor="login-password">Password</label>
          <div className="pw-wrap">
            <input
              id="login-password"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              placeholder="Your password"
              aria-invalid={Boolean(errors.password)}
              aria-describedby={
                errors.password ? "login-password-error" : undefined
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
            <p className="field-error" id="login-password-error" role="alert">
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
          {pending ? "Signing in…" : "Sign in"}
        </button>
      </form>
    </AuthShell>
  );
}