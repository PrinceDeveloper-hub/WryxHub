import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ThemeToggle } from "@/components/ThemeToggle";

type AuthShellProps = {
  eyebrow: string;
  title: ReactNode;
  sub: string;
  points: string[];
  kicker: string;
  heading: string;
  lead: string;
  alt: ReactNode;
  children: ReactNode;
};

export function AuthShell({
  eyebrow,
  title,
  sub,
  points,
  kicker,
  heading,
  lead,
  alt,
  children,
}: AuthShellProps) {
  return (
    <div className="auth">
      <aside className="auth-aside">
        <Link to="/" className="brand brand-light auth-brand">
          <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="12" cy="12" r="12" fill="#5b7cf0" />
            <path
              d="M5 10.2c2.3-1.6 4.7-1.6 7 0s4.7 1.6 7 0M5 14.2c2.3-1.6 4.7-1.6 7 0s4.7 1.6 7 0"
              fill="none"
              stroke="#fff"
              strokeWidth="1.8"
              strokeLinecap="round"
            />
          </svg>
          <span>WryxHub</span>
        </Link>

        <div className="auth-aside-body">
          <p className="eyebrow eyebrow-dark">{eyebrow}</p>
          <h2 className="auth-title">{title}</h2>
          <p className="auth-sub">{sub}</p>

          <ul className="auth-points">
            {points.map((point) => (
              <li key={point}>{point}</li>
            ))}
          </ul>
        </div>

        <p className="auth-aside-foot">One space. Every conversation.</p>
      </aside>

      <main className="auth-main">
        <div className="auth-top">
          <Link to="/" className="auth-back">
            Back to site
          </Link>
          <ThemeToggle />
        </div>

        <div className="auth-card">
          <p className="eyebrow auth-kicker">{kicker}</p>
          <h1 className="auth-h">{heading}</h1>
          <p className="auth-lead">{lead}</p>

          {children}

          <p className="auth-alt">{alt}</p>
        </div>
      </main>
    </div>
  );
}

export function GoogleButton() {
  return (
    <a className="btn-google" href="/api/auth/google">
      <svg viewBox="0 0 18 18" width="17" height="17" aria-hidden="true">
        <path
          fill="#4285F4"
          d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.91c1.7-1.57 2.69-3.88 2.69-6.62Z"
        />
        <path
          fill="#34A853"
          d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.91-2.26c-.81.54-1.84.86-3.05.86-2.34 0-4.32-1.58-5.03-3.7H.96v2.33A9 9 0 0 0 9 18Z"
        />
        <path
          fill="#FBBC05"
          d="M3.97 10.72a5.4 5.4 0 0 1 0-3.44V4.95H.96a9 9 0 0 0 0 8.1l3.01-2.33Z"
        />
        <path
          fill="#EA4335"
          d="M9 3.58c1.32 0 2.51.46 3.44 1.35l2.58-2.58C13.46.89 11.43 0 9 0A9 9 0 0 0 .96 4.95l3.01 2.33C4.68 5.16 6.66 3.58 9 3.58Z"
        />
      </svg>
      Continue with Google
    </a>
  );
}
