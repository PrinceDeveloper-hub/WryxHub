/**
 * Clerk `appearance` themes using WryxHub claymorphism design tokens.
 * Passed to `<ClerkProvider appearance={...}>` so prebuilt modals (`SignInButton`,
 * `UserButton`, verification, forgot-password, error states) follow light/dark mode
 * with zero purple and zero default Clerk palette leaks.
 */
export const darkClerkAppearance = {
  variables: {
    colorPrimary: '#B7F34A',
    colorBackground: '#1E201C',
    colorText: '#EDEAE2',
    colorTextSecondary: '#C8C5BC',
    colorInputBackground: '#141613',
    colorInputText: '#EDEAE2',
    colorDanger: '#FF8A80',
    borderRadius: '20px',
    fontFamily: '"Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif',
  },
  elements: {
    card: {
      backgroundImage: 'var(--clay-bg-raised)',
      boxShadow: 'var(--clay-shadow-raised)',
      borderRadius: 'var(--r-card)',
      border: '0',
      maxWidth: '420px',
    },
    formButtonPrimary: {
      backgroundImage: 'var(--clay-bg-lime)',
      color: 'var(--on-accent)',
      boxShadow: 'var(--clay-shadow-lime)',
      borderRadius: 'var(--r-chip)',
      border: '0',
      fontWeight: '600',
    },
    formFieldInput: {
      backgroundImage: 'var(--clay-bg-sunken)',
      boxShadow: 'var(--clay-shadow-sunken)',
      borderRadius: 'var(--r-input)',
      color: 'var(--ink)',
      border: '0',
    },
    socialButtonsBlockButton: {
      backgroundImage: 'var(--clay-bg-raised)',
      boxShadow: 'var(--clay-shadow-raised)',
      color: 'var(--ink)',
      borderRadius: 'var(--r-chip)',
      border: '0',
    },
    headerTitle: {
      fontFamily: 'var(--font-display)',
      color: 'var(--ink)',
      fontWeight: '600',
    },
    headerSubtitle: {
      fontFamily: 'var(--font-body)',
      color: 'var(--ink-2)',
    },
    footerActionLink: {
      color: 'var(--ink-2)',
    },
    dividerLine: {
      backgroundColor: 'var(--line)',
    },
    footer: {
      backgroundColor: 'transparent',
      backgroundImage: 'none',
    },
    badge: {
      backgroundColor: 'var(--surface-2)',
      color: 'var(--ink-2)',
    },
    formFieldErrorText: {
      color: 'var(--error-text)',
    },
    otpCodeFieldInput: {
      backgroundImage: 'var(--clay-bg-sunken)',
      boxShadow: 'var(--clay-shadow-sunken)',
      borderRadius: 'var(--r-input)',
      color: 'var(--ink)',
      border: '0',
    },
  },
} as const;

export const lightClerkAppearance = {
  variables: {
    colorPrimary: '#345E00',
    colorBackground: '#F6F3EC',
    colorText: '#111210',
    colorTextSecondary: '#3A3D36',
    colorInputBackground: '#E8E3D8',
    colorInputText: '#111210',
    colorDanger: '#B42318',
    borderRadius: '20px',
    fontFamily: '"Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif',
  },
  elements: {
    card: {
      backgroundImage: 'var(--clay-bg-raised)',
      boxShadow: 'var(--clay-shadow-raised)',
      borderRadius: 'var(--r-card)',
      border: '0',
      maxWidth: '420px',
    },
    formButtonPrimary: {
      backgroundColor: 'var(--ink)',
      backgroundImage: 'none',
      color: 'var(--bg)',
      boxShadow: 'var(--clay-shadow-raised)',
      borderRadius: 'var(--r-chip)',
      border: '0',
      fontWeight: '600',
    },
    formFieldInput: {
      backgroundImage: 'var(--clay-bg-sunken)',
      boxShadow: 'var(--clay-shadow-sunken)',
      borderRadius: 'var(--r-input)',
      color: 'var(--ink)',
      border: '0',
    },
    socialButtonsBlockButton: {
      backgroundImage: 'var(--clay-bg-raised)',
      boxShadow: 'var(--clay-shadow-raised)',
      color: 'var(--ink)',
      borderRadius: 'var(--r-chip)',
      border: '0',
    },
    headerTitle: {
      fontFamily: 'var(--font-display)',
      color: 'var(--ink)',
      fontWeight: '600',
    },
    headerSubtitle: {
      fontFamily: 'var(--font-body)',
      color: 'var(--ink-2)',
    },
    footerActionLink: {
      color: 'var(--ink-2)',
    },
    dividerLine: {
      backgroundColor: 'var(--line)',
    },
    footer: {
      backgroundColor: 'transparent',
      backgroundImage: 'none',
    },
    badge: {
      backgroundColor: 'var(--surface-2)',
      color: 'var(--ink-2)',
    },
    formFieldErrorText: {
      color: 'var(--error-text)',
    },
    otpCodeFieldInput: {
      backgroundImage: 'var(--clay-bg-sunken)',
      boxShadow: 'var(--clay-shadow-sunken)',
      borderRadius: 'var(--r-input)',
      color: 'var(--ink)',
      border: '0',
    },
  },
} as const;
