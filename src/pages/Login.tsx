import { useEffect, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { Eye, EyeOff } from "lucide-react";
import { AuthShell } from "@/components/AuthShell";
import { ClerkSignInForm } from "@/components/auth/ClerkSignInForm";
import { ClerkSignUpForm } from "@/components/auth/ClerkSignUpForm";
import { clerkConfigured, setLocalSession, useAuth } from "@/lib/auth";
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

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

type Errors = {
  fullName?: string;
  email?: string;
  password?: string;
};

const switchLink = "font-label-lg text-dark-secondary underline-offset-4 hover:underline";

const memberPoints = [
  "All your conversations in one place",
  "Audio, video and screen sharing built in",
  "Search across every room you belong to",
];

const signupPoints = [
  "Rooms for every project and every team",
  "Go live without leaving the conversation",
  "Hal writes the summary and assigns the follow-ups",
];

/** Only same-origin, absolute in-app paths are allowed as a post-login target. */
function safeNext(raw: string | null) {
  return raw && raw.startsWith("/") && !raw.startsWith("//") ? raw : "/app";
}

export default function Login() {
  const { isLoaded, isSignedIn } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { pathname } = useLocation();

  const isSignup = pathname.startsWith("/signup") || params.get("mode") === "signup";
  const next = safeNext(params.get("next"));

  // Redirect once a session exists (our forms call onSuccess too, but this
  // catches sign-ins that happen in another tab or a restored session).
  useEffect(() => {
    if (isLoaded && isSignedIn) {
      navigate(next, { replace: true });
    }
  }, [isLoaded, isSignedIn, navigate, next]);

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

  // Keep ?next= when switching between the two forms.
  const switchTo = (target: "signin" | "signup") => {
    const keepNext = params.get("next");
    const query = keepNext ? `?next=${encodeURIComponent(keepNext)}` : "";
    navigate(`${target === "signup" ? "/signup" : "/login"}${query}`);
  };

  const alt = isSignup ? (
    <>
      Already have an account?{" "}
      <button type="button" onClick={() => switchTo("signin")} className={switchLink}>
        Sign in
      </button>
      <span className="mt-gutter-md block text-dark-outline">
        Team admin?{" "}
        <Link to="/admin/login" className={switchLink}>
          Admin sign in
        </Link>
      </span>
    </>
  ) : (
    <>
      New to WryxHub?{" "}
      <button type="button" onClick={() => switchTo("signup")} className={switchLink}>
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
      eyebrow={isSignup ? "GET STARTED" : "Live now"}
      title={isSignup ? "Create your account" : "Sign in to your account"}
      sub={
        isSignup
          ? "One account for every room, call and decision your team makes."
          : "Sign in to access your rooms, messages and meetings."
      }
      points={isSignup ? signupPoints : memberPoints}
      lead={
        isSignup
          ? "Set up a space for conversations, live sessions and the notes that come out of them."
          : "Use your work email to pick up where your team left off."
      }
      alt={alt}
    >
      {clerkConfigured ? (
        isSignup ? (
          <ClerkSignUpForm onSuccess={() => navigate(next, { replace: true })} />
        ) : (
          <ClerkSignInForm onSuccess={() => navigate(next, { replace: true })} />
        )
      ) : (
        <LocalAuthForm
          isSignup={isSignup}
          next={next}
          onModeChange={() => switchTo(isSignup ? "signin" : "signup")}
          key={isSignup ? "signup" : "signin"}
        />
      )}
    </AuthShell>
  );
}

/**
 * Offline demo form (no Clerk key): writes the mock session to localStorage so
 * the workspace still opens without any backend. The admin account is
 * admin@admin.com / password.
 */
function LocalAuthForm({
  isSignup,
  next,
  onModeChange,
}: {
  isSignup: boolean;
  next: string;
  onModeChange: () => void;
}) {
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [failure, setFailure] = useState("");

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const data = new FormData(event.currentTarget);
    const fullName = String(data.get("fullName") ?? "").trim();
    const email = String(data.get("email") ?? "").trim();
    const password = String(data.get("password") ?? "").trim();

    const found: Errors = {};
    if (isSignup && fullName.length < 2) found.fullName = "Full name must be at least 2 characters";
    if (!EMAIL.test(email)) found.email = "Enter a valid email address";
    if (password.length < 6) found.password = "Password must be at least 6 characters";

    setErrors(found);
    setFailure("");
    if (Object.keys(found).length > 0) return;

    if (!isSignup) {
      const signedIn = await signIn(email, password);
      if (!signedIn) {
        setFailure("Email or password is not correct");
        return;
      }
      navigate(signedIn.role === "admin" ? "/admin" : next, { replace: true });
      return;
    }

    // Local demo mode: keep the display name alongside the session so the
    // workspace greets the person who just signed up.
    setLocalSession({ email, name: fullName, role: "user" });
    navigate(next, { replace: true });
  }

  return (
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

      <button type="button" onClick={onModeChange} className={switchLink}>
        {isSignup ? "I already have an account" : "Create an account instead"}
      </button>
    </form>
  );
}
