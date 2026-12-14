import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { SignIn, useUser, useClerk } from "@clerk/react";
import { Icon } from "@/components/Icon";
import { AuthShell } from "@/components/AuthShell";
import { useLocalAuth } from "@/components/LocalAuthProvider";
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
 * - Clerk mode: Clerk form, then the account must have `publicMetadata.role = "admin"`.
 * - Local mode: only the demo admin account (admin@admin.com / password) is accepted.
 */
export default function AdminLogin() {
  const isClerkMode = !!import.meta.env.VITE_CLERK_PUBLISHABLE_KEY;
  return isClerkMode ? <ClerkAdminLogin /> : <LocalAdminLogin />;
}

function ClerkAdminLogin() {
  const { user, isLoaded } = useUser();
  const { signOut } = useClerk();
  const navigate = useNavigate();
  const [denied, setDenied] = useState(false);

  useEffect(() => {
    if (!isLoaded || !user) {
      setDenied(false);
      return;
    }
    const role = (user.publicMetadata as { role?: string } | undefined)?.role;
    if (role === "admin") {
      navigate("/admin", { replace: true });
    } else {
      setDenied(true);
    }
  }, [isLoaded, user, navigate]);

  if (denied) {
    return (
      <AuthShell
        eyebrow="Admin access"
        title="This account is not an admin"
        sub="Admin rooms, member roles and moderation tools are limited to admin accounts."
        points={adminPoints}
        kicker="Access denied"
        heading="Ask the workspace owner to grant your account the admin role."
        lead="Sign out and use an admin account to continue."
        alt={
          <Link to="/login" className={switchLink}>
            Go to member sign in
          </Link>
        }
      >
        <div className="flex flex-col gap-gutter-md">
          <button type="button" className={solidButton} onClick={() => signOut()}>
            Sign out
          </button>
          <Link to="/app" className="text-center text-body-sm text-dark-outline hover:text-dark-on-surface">
            Back to workspace
          </Link>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      eyebrow="Admin access"
      title="Sign in as an admin"
      sub="Moderation, members and stream controls live behind the admin console."
      points={adminPoints}
      kicker="Admins only"
      heading="Use the account that owns this workspace."
      lead="Member accounts are sent back to the member sign in page."
      alt={
        <Link to="/login" className={switchLink}>
          Go to member sign in
        </Link>
      }
    >
      <SignIn
        routing="path"
        path="/admin/login"
        signInUrl="/admin/login"
        signUpUrl="/login?mode=signup"
        fallbackRedirectUrl="/admin"
        appearance={{
          elements: {
            formButtonPrimary: solidButton,
            card: authForm,
          },
        }}
      />
    </AuthShell>
  );
}

function LocalAdminLogin() {
  const { signIn } = useLocalAuth();
  const navigate = useNavigate();
  const [showPassword, setShowPassword] = useState(false);
  const [failure, setFailure] = useState("");

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFailure("");
    const data = new FormData(event.currentTarget);
    const email = String(data.get("email") ?? "").trim();
    const password = String(data.get("password") ?? "");

    const signedIn = await signIn(email, password);
    if (signedIn?.role === "admin") {
      navigate("/admin", { replace: true });
      return;
    }
    setFailure("Use an admin account to continue. Demo admin: admin@admin.com / password");
  }

  return (
    <AuthShell
      eyebrow="Admin access"
      title="Sign in as an admin"
      sub="Moderation, members and stream controls live behind the admin console."
      points={adminPoints}
      kicker="Admins only"
      heading="Demo admin: admin@admin.com / password"
      lead="Member accounts cannot open the admin console."
      alt={
        <Link to="/login" className={switchLink}>
          Go to member sign in
        </Link>
      }
    >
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
            placeholder="admin@admin.com"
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
    </AuthShell>
  );
}
