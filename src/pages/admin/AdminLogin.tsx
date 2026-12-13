import { useState, type FormEvent, useEffect } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Eye, EyeOff } from "lucide-react";
import { AuthShell, GoogleButton } from "@/components/AuthShell";
import { useAuth } from "@/lib/auth";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

type Errors = {
  fullName?: string;
  email?: string;
  password?: string;
};

type FormMode = "signin" | "signup";

export default function AdminLogin() {
  const { isLoaded, isSignedIn, signIn: authSignIn } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [failure, setFailure] = useState("");
  const [mode, setMode] = useState<FormMode>("signin");

  // Redirect if already signed in
  useEffect(() => {
    if (isLoaded && isSignedIn) {
      const next = params.get("next");
      const safeNext = next && next.startsWith("/") && !next.startsWith("//") ? next : "/admin";
      navigate(safeNext, { replace: true });
    }
  }, [isLoaded, isSignedIn, navigate, params]);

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
    if (fullName.length < 2) next.fullName = "Full name must be at least 2 characters";
    if (!EMAIL.test(email)) next.email = "Enter a valid email address";
    if (password.length < 6) next.password = "Password must be at least 6 characters";

    setErrors(next);
    setFailure("");
    if (Object.keys(next).length > 0) return;

    if (mode === "signin") {
      const signedIn = await authSignIn(email, password);
      if (signedIn) {
        const nextPath = params.get("next");
        const fallback = signedIn?.role === "admin" ? "/admin" : "/admin";
        const safeNext = nextPath && nextPath.startsWith("/") && !nextPath.startsWith("//")
          ? nextPath
          : null;
        navigate(safeNext ?? fallback, { replace: true });
        return;
      }
      setFailure("Email or password is not correct");
    } else {
      try {
        if (fullName.length < 2) throw new Error("Full name must be at least 2 characters");
        if (email.length < 5) throw new Error("Email must be at least 5 characters");
        if (password.length < 6) throw new Error("Password must be at least 6 characters");

        // Create session for the new user
        const newSession = {
          email,
          name: fullName,
          role: "user" as const,
        };

        localStorage.setItem("wryxhub.session", JSON.stringify(newSession));
        navigate("/admin", { replace: true });
      } catch (err: any) {
        setFailure(err.message || "Account creation failed. Please try again.");
      }
    }
  }

  function toggleMode() {
    setMode((prev) => (prev === "signin" ? "signup" : "signin"));
    setErrors({});
    setFailure("");
  }

  const isSignup = mode === "signup";
  const titleText = isSignup ? "Create admin account" : "Sign in to admin";
  const eyebrowText = isSignup ? "ADMIN SETUP" : "Admin access";
  const kickerText = isSignup ? "Admin" : "Admin panel";
  const leadText = isSignup
    ? "Set up your admin account to manage the workspace."
    : "Use your admin credentials to access the dashboard.";
  const altContent = isSignup
    ? (
      <>
        Already have an account? <Link to="/" onClick={toggleMode}>Sign in</Link>
      </>
    )
    : (
      <>
        <Link to="/login">Switch to user login</Link>
      </>
    );

  return (
    <AuthShell
      eyebrow={eyebrowText}
      title={titleText}
      sub={isSignup
        ? "Admin account for workspace management."
        : "Sign in to access the admin dashboard."}
      points={isSignup
        ? [
            "Manage members, rooms, and settings",
            "View moderation reports",
            "Configure workspace defaults",
          ]
        : [
            "Access admin dashboard",
            "Manage all workspace data",
            "Configure settings",
          ]
      }
      kicker={kickerText}
      heading={titleText}
      lead={leadText}
      alt={altContent}
    >
      <GoogleButton />

      <div className="auth-or">
        <span>{isSignup ? "Sign in with Google" : "or"}</span>
      </div>

      <form className="auth-form" onSubmit={onSubmit} noValidate>
        {isSignup && (
          <div className="field">
            <label htmlFor="signup-full-name">Full name</label>
            <input
              id="signup-full-name"
              name="fullName"
              type="text"
              autoComplete="name"
              placeholder="Admin Name"
              aria-invalid={Boolean(errors.fullName)}
              aria-describedby={errors.fullName ? "signup-full-name-error" : undefined}
            />
            {errors.fullName && (
              <p className="field-error" id="signup-full-name-error" role="alert">
                {errors.fullName}
              </p>
            )}
          </div>
        )}

        <div className="field">
          <label htmlFor="login-email">Admin email</label>
          <input
            id="login-email"
            name="email"
            type="email"
            autoComplete="email"
            placeholder="admin@company.com"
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
              aria-describedby={errors.password ? "login-password-error" : undefined}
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

        <button className="btn-solid" type="submit">
          {isSignup ? "Create admin account" : "Sign in to admin"}
        </button>
      </form>

      <div className="auth-switch">
        {altContent}
      </div>
    </AuthShell>
  );
}