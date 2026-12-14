import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Icon } from "@/components/Icon";
import { AuthShell } from "@/components/AuthShell";
import { ClerkSignInForm } from "@/components/auth/ClerkSignInForm";
import {
  clerkConfigured,
  useAuth,
  DEMO_ADMIN_EMAIL,
  DEMO_ADMIN_PASSWORD,
} from "@/lib/auth";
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

const adminPoints = [
  "Review reports and the safety queue",
  "Manage members, roles and zones",
  "Audit streams, replays and logs",
];

const switchLink = "font-label-lg text-dark-secondary underline-offset-4 hover:underline";

/**
 * Separate sign-in for admins at /admin/login.
 * - Clerk mode: our own form drives Clerk headlessly; after the session exists
 *   the account must be an admin (`publicMetadata.role = "admin"` or an email
 *   listed in VITE_CLERK_ADMIN_EMAILS).
 * - Local mode: only the demo admin account is accepted.
 */
export default function AdminLogin() {
  const { isLoaded, isSignedIn, user, signOut } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();

  const isAdmin = user?.role === "admin";

  useEffect(() => {
    if (isLoaded && isSignedIn && isAdmin) {
      const next = params.get("next");
      const target = next && next.startsWith("/") && !next.startsWith("//") ? next : "/admin";
      navigate(target, { replace: true });
    }
  }, [isLoaded, isSignedIn, isAdmin, navigate, params]);

  if (!isLoaded || (isSignedIn && !user)) {
    return (
      <div className="flex h-screen items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
      </div>
    );
  }

  if (isSignedIn) {
    if (isAdmin) return null;
    return <NotAnAdmin email={user?.email ?? ""} onSignOut={() => void signOut()} />;
  }

  return (
    <AuthShell
      eyebrow="Admin access"
      title="Sign in as an admin"
      sub="Moderation, members and stream controls live behind the admin console."
      points={adminPoints}
      lead={
        clerkConfigured
          ? "Use the Clerk account that owns this workspace."
          : `Demo admin: ${DEMO_ADMIN_EMAIL} / ${DEMO_ADMIN_PASSWORD}`
      }
      alt={
        <Link to="/login" className={switchLink}>
          Go to member sign in
        </Link>
      }
    >
      {clerkConfigured ? <ClerkSignInForm submitLabel="Sign in to admin" /> : <LocalAdminForm />}
    </AuthShell>
  );
}

function NotAnAdmin({ email, onSignOut }: { email: string; onSignOut: () => void }) {
  return (
    <AuthShell
      eyebrow="Admin access"
      title="This account is not an admin"
      sub="Admin rooms, member roles and moderation tools are limited to admin accounts."
      points={adminPoints}
      kicker="Access denied"
      heading={
        email
          ? `Signed in as ${email}. Ask the workspace owner to grant this account the admin role.`
          : "Ask the workspace owner to grant your account the admin role."
      }
      lead="Sign out and use an admin account to continue."
      alt={
        <Link to="/login" className={switchLink}>
          Go to member sign in
        </Link>
      }
    >
      <div className="flex flex-col gap-gutter-md">
        <button type="button" className={solidButton} onClick={onSignOut}>
          Sign out
        </button>
        <Link
          to="/app"
          className="text-center text-body-sm text-dark-outline hover:text-dark-on-surface"
        >
          Back to workspace
        </Link>
      </div>
    </AuthShell>
  );
}

function LocalAdminForm() {
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const [showPassword, setShowPassword] = useState(false);
  const [failure, setFailure] = useState("");

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFailure("");
    const data = new FormData(event.currentTarget);
    const email = String(data.get("email") ?? "").trim();
    const password = String(data.get("password") ?? "");

    if (email.toLowerCase() !== DEMO_ADMIN_EMAIL || password !== DEMO_ADMIN_PASSWORD) {
      setFailure(`Use the admin account to continue. Demo admin: ${DEMO_ADMIN_EMAIL} / ${DEMO_ADMIN_PASSWORD}`);
      return;
    }

    const signedIn = await signIn(email, password);
    if (signedIn?.role === "admin") {
      navigate("/admin", { replace: true });
      return;
    }
    setFailure("Use an admin account to continue.");
  }

  return (
    <form className={authForm} onSubmit={onSubmit} noValidate>
      <div className={fieldGroup}>
        <label htmlFor="admin-email" className={fieldLabel}>
          Admin email
        </label>
        <input
          className={fieldInput}
          id="admin-email"
          name="email"
          type="email"
          autoComplete="email"
          placeholder={DEMO_ADMIN_EMAIL}
          required
        />
      </div>

      <div className={fieldGroup}>
        <label htmlFor="admin-password" className={fieldLabel}>
          Password
        </label>
        <div className={pwWrap}>
          <input
            className={`${fieldInput} ${pwInput}`}
            id="admin-password"
            name="password"
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            placeholder="Your password"
            required
          />
          <button
            type="button"
            className={pwToggle}
            onClick={() => setShowPassword((value) => !value)}
            aria-label={showPassword ? "Hide password" : "Show password"}
          >
            <Icon name={showPassword ? "visibility_off" : "visibility"} size={18} />
          </button>
        </div>
      </div>

      {failure && (
        <p className={authError} role="alert">
          {failure}
        </p>
      )}

      <button className={solidButton} type="submit">
        Sign in to admin
      </button>
    </form>
  );
}
