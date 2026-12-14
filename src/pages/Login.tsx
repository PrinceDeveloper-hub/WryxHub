import { useEffect, useState, type FormEvent } from "react";
import {
  authError,
  authForm,
  fieldError,
  fieldGroup,
  fieldInput,
  fieldLabel,
  pwInput,
  pwToggle,
  pwWrap,
  solidButton,
} from "@/lib/ui";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Eye, EyeOff } from "lucide-react";
import { AuthShell } from "@/components/AuthShell";
import { useAuth } from "@/lib/auth";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

type Errors = {
  fullName?: string;
  email?: string;
  password?: string;
};

type FormMode = "signin" | "signup";

export default function Login() {
  const { isLoaded, isSignedIn, user, signIn, signUp } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [failure, setFailure] = useState("");
  const [mode, setMode] = useState<FormMode>(params.get("mode") === "signup" ? "signup" : "signin");

  // Redirect if already signed in
  useEffect(() => {
    if (isLoaded && isSignedIn) {
      const next = params.get("next");
      const fallback = user?.role === "admin" ? "/admin" : "/app";
      const safeNext = next && next.startsWith("/") && !next.startsWith("//") ? next : fallback;
      navigate(safeNext, { replace: true });
    }
  }, [isLoaded, isSignedIn, user, navigate, params]);

  if (!isLoaded) {
    return (
      <div className="flex h-screen items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
      </div>
    );
  }

  if (isSignedIn) {
    return null;
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const data = new FormData(event.currentTarget);
    const fullName = String(data.get("fullName") ?? "").trim();
    const email = String(data.get("email") ?? "").trim();
    const password = String(data.get("password") ?? "").trim();

    const next: Errors = {};
    if (mode === "signup" && fullName.length < 2) {
      next.fullName = "Full name must be at least 2 characters";
    }
    if (!EMAIL.test(email)) next.email = "Enter a valid email address";
    if (mode === "signup" && password.length < 6) {
      next.password = "Password must be at least 6 characters";
    }
    if (mode === "signin" && password.length < 1) {
      next.password = "Enter your password";
    }

    setErrors(next);
    setFailure("");
    if (Object.keys(next).length > 0) return;

    if (mode === "signin") {
      const signedIn = await signIn(email, password);
      if (signedIn) {
        const nextPath = params.get("next");
        const fallback = signedIn.role === "admin" ? "/admin" : "/app";
        const safeNext = nextPath && nextPath.startsWith("/") && !nextPath.startsWith("//") ? nextPath : null;
        navigate(safeNext ?? fallback, { replace: true });
        return;
      }
      setFailure("Email or password is not correct");
    } else {
      const created = await signUp(fullName, email, password);
      if (created) {
        navigate("/app", { replace: true });
        return;
      }
      setFailure("That account already exists. Sign in instead.");
    }
  }

  function toggleMode() {
    setMode((prev) => (prev === "signin" ? "signup" : "signin"));
    setErrors({});
    setFailure("");
  }

  const isSignup = mode === "signup";
  const titleText = isSignup ? "Create your account" : "Sign in to your account";
  const eyebrowText = isSignup ? "GET STARTED" : "Live now";
  const kickerText = isSignup ? "Welcome" : "Welcome back";
  const leadText = isSignup
    ? "Set up a space for conversations, live sessions and the notes that come out of them."
    : "Use your work email to pick up where your team left off.";
  const switchLink = "font-label-lg text-dark-secondary underline-offset-4 hover:underline";
  const altContent = isSignup ? (
    < >
      Already have an account?{" "}
      <button type="button" onClick={toggleMode} className={switchLink}>
        Sign in
      </button>
    </>
  ) : (
    < >
      New to WryxHub?{" "}
      <button type="button" onClick={toggleMode} className={switchLink}>
        Create an account
      </button>
      <span className="mt-gutter-md block text-dark-outline">
        Team admin?{" "}
        <Link to="/admin/login" className={switchLink}>
          Admin sign in
        </Link>
      </span>
    </>
  );

  return (
    <AuthShell
      eyebrow={eyebrowText}
      title={titleText}
      sub={isSignup
        ? "One account for every room, call and decision your team makes."
        : "Sign in to access your rooms, messages and meetings."}
      points={isSignup
        ? [
            "Rooms for every project and every team",
            "Go live without leaving the conversation",
            "Hal writes the summary and assigns the follow-ups",
          ]
        : [
            "All your conversations in one place",
            "Audio, video and screen sharing built in",
            "Search across every room you belong to",
          ]}
      kicker={kickerText}
      heading={titleText}
      lead={leadText}
      alt={altContent}
    >
      <form className={authForm} onSubmit={onSubmit} noValidate>
        {isSignup && (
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
              placeholder="Ram"
              aria-invalid={Boolean(errors.fullName)}
              aria-describedby={errors.fullName ? "signup-full-name-error" : undefined}
            />
            {errors.fullName && (
              <p className={fieldError} id="signup-full-name-error" role="alert">
                {errors.fullName}
              </p>
            )}
          </div>
        )}

        <div className={fieldGroup}>
          <label htmlFor="login-email" className={fieldLabel}>
            Work email
          </label>
          <input
            className={fieldInput}
            id="login-email"
            name="email"
            type="email"
            autoComplete="email"
            placeholder="you@company.com"
            aria-invalid={Boolean(errors.email)}
            aria-describedby={errors.email ? "login-email-error" : undefined}
          />
          {errors.email && (
            <p className={fieldError} id="login-email-error" role="alert">
              {errors.email}
            </p>
          )}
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
              aria-invalid={Boolean(errors.password)}
              aria-describedby={errors.password ? "login-password-error" : undefined}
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
          {errors.password && (
            <p className={fieldError} id="login-password-error" role="alert">
              {errors.password}
            </p>
          )}
        </div>

        {failure && (
          <p className={authError} role="alert">
            {failure}
          </p>
        )}

        <button className={solidButton} type="submit">
          {isSignup ? "Create account" : "Sign in"}
        </button>
      </form>
    </AuthShell>
  );
}