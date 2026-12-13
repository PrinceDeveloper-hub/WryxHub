// LocalStorage-based mock auth for local development
// Demo credentials:
// - admin@admin.com / password
// - user@user.com / User@123

export interface LocalUser {
  id: string;
  name: string;
  email: string;
  image?: string;
}

const STORAGE_KEY = "wryxhub_auth";

const DEMO_USERS: LocalUser[] = [
  {
    id: "admin_1",
    name: "Admin User",
    email: "admin@admin.com",
    image: undefined,
  },
  {
    id: "user_1",
    name: "Test User",
    email: "user@user.com",
    image: undefined,
  },
];

export function getStoredAuth(): { user: LocalUser; token: string } | null {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored) {
      return JSON.parse(stored);
    }
  } catch {}
  return null;
}

export function setStoredAuth(user: LocalUser, token: string) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ user, token }));
}

export function clearStoredAuth() {
  localStorage.removeItem(STORAGE_KEY);
}

export function verifyCredentials(email: string, password: string): LocalUser | null {
  const normalizedEmail = email.trim().toLowerCase();
  
  if (normalizedEmail === "admin@admin.com" && password === "password") {
    return DEMO_USERS.find(u => u.email === "admin@admin.com") || null;
  }
  
  if (normalizedEmail === "user@user.com" && password === "User@123") {
    return DEMO_USERS.find(u => u.email === "user@user.com") || null;
  }
  
  return null;
}

export function createMockToken(): string {
  return `mock_token_${Date.now()}_${Math.random().toString(36).slice(2)}`;
}
