import React from "react";

interface AuthShellProps {
  eyebrow: string;
  title: string;
  sub: string;
  points?: string[];
  kicker: string;
  heading: string;
  lead: string;
  alt: React.ReactNode;
  GoogleButton?: React.ComponentType;
  children?: React.ReactNode;
}

export const AuthShell = ({
  eyebrow,
  title,
  sub,
  points,
  kicker,
  heading,
  lead,
  alt,
  GoogleButton,
  children,
}: AuthShellProps) => {
  return (
    <div className="min-h-screen bg-background p-4">
      <div className="max-w-7xl mx-auto">
        <div className="flex flex-col items-center justify-center py-12">
          <p className="mb-4 text-sm text-muted-foreground">{eyebrow}</p>

          <h2 className="mb-6 text-3xl font-bold">{title}</h2>

          <p className="mb-8 text-base text-muted-foreground">{sub}</p>

          {points && points.length > 0 && (
            <div className="mb-8 space-y-2 max-w-md">
              {points.map((point, index) => (
                <div key={index} className="flex items-start gap-3">
                  <div className="flex-shrink-0 h-5 w-5 rounded-full bg-primary flex items-center justify-center text-xs font-medium text-primary-foreground">
                    {index + 1}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium">{point}</p>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="mb-8">
            <p className="text-sm text-muted-foreground mb-2">{kicker}</p>

            <h3 className="font-semibold text-lg">{heading}</h3>

            <p className="text-muted-foreground">{lead}</p>
          </div>

          <div className="mb-6">
            {alt}
          </div>

          <div className="flex flex-col items-center gap-4">
            {GoogleButton ? (
              <GoogleButton />
            ) : (
              <button className="btn-primary">Sign in with Google</button>
            )}

            <div className="auth-or">
              <span>or</span>
            </div>

            <div className="auth-form">
              {children}
            </div>
          </div>

          <div className="auth-switch">
            {/* Children can provide the switch content */}
          </div>
        </div>
      </div>
    </div>
  );
};

// Export a default GoogleButton component
export const GoogleButton: React.ComponentType = ({
  className,
  ...rest
}: any) => (
  <button className={className || "btn-primary"} {...rest}>
    Sign in with Google
  </button>
);