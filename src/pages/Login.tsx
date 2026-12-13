import { useEffect, useState, type FormEvent } from "react";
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

export default function Login() {
  const { isLoaded, isSignedIn, signIn: authSignIn } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [failure, setFailure] = useState("");
  const [mode, setMode] = useState<FormMode>("signin");

  const clerkPublishableKey = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY;
  const isClerkMode = !!clerkPublishableKey;

  // Redirect if already signed in
  useEffect(() => {
    if (isLoaded && isSignedIn) {
      const next = params.get("next");
      const safeNext = next && next.startsWith("/") && !next.startsWith("//") ? next : "/app";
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
        const fallback = signedIn?.role === "admin" ? "/admin" : "/app";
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
        navigate("/app", { replace: true });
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
  const titleText = isSignup ? "Create your account" : "Sign in to your account";
  const eyebrowText = isSignup ? "GET STARTED" : "Live now";
  const kickerText = isSignup ? "Welcome" : "Welcome back";
  const leadText = isSignup
    ? "Set up a space for conversations, live sessions and the notes that come out of them."
    : "Use your work email to pick up where your team left off.";
  const altContent = isSignup
    ? (
      <>
        Already have an account? <Link to="/" onClick={toggleMode}>Sign in</Link>
      </>
    )
    : (
      <>
        New to WryxHub? <Link to="/create">Create an account</Link>
      </>
    );

  // Clerk mode: use Clerk's SignIn component
  if (isClerkMode) {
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
            ]
        }
        kicker={kickerText}
        heading={titleText}
        lead={leadText}
        alt={altContent}
      >
        <GoogleButton />
        <div className="auth-or">
          <span>or</span>
        </div>
        <div className="auth-form">
          <ClerkSignIn />
        </div>
      </AuthShell>
    );
  }

  // LocalStorage mode: use custom form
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
              placeholder="Ram"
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
          {isSignup ? "Create account" : "Sign in"}
        </button>
      </form>

      <div className="auth-switch">
        {isSignup ? (
          <>
            Already have an account? <Link to="/" onClick={toggleMode}>Sign in</Link>
          </>
        ) : (
          <>
            New to WryxHub? <Link to="/create">Create an account</Link>
          </>
        )}
      </div>
    </AuthShell>
  );
}

// Lazy load Clerk's SignIn component
function ClerkSignIn() {
  const [SignIn, setSignIn] = useState<React.ComponentType<any> | null>(null);
  const [loading, setLoading] = useState(true);
  const [params] = useSearchParams();

  useEffect(() => {
    import("@clerk/react").then((mod) => {
      setSignIn(mod.SignIn);
      setLoading(false);
    });
  }, []);

  if (loading) {
    return <div className="flex h-64 items-center justify-center"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" /></div>;
  }

  if (!SignIn) return null;

  return (
    <SignIn
      routing="path"
      signInUrl="/login"
      signUpUrl="/login?mode=signup"
      afterSignInUrl={params.get("next") || "/app"}
      afterSignUpUrl="/app"
      appearance={{
        elements: {
          formButtonPrimary: "btn-solid",
          card: "auth-form",
        },
      }}
    />
  );
}