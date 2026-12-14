import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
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
 * Local mode only: the demo admin account is admin@admin.com / password.
 */
export default function AdminLogin() {
  const { user, signIn, signOut } = useLocalAuth();
  const navigate = useNavigate();
  const [showPassword, setShowPassword] = useState(false);
  const [failure, setFailure] = useState("");

  // An admin who is already signed in skips the form.
  useEffect(() => {
    if (user?.role === "admin") navigate("/admin", { replace: true });
  }, [user, navigate]);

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

    // A member account (or bad credentials) must not leave a session behind.
    if (signedIn) signOut();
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
