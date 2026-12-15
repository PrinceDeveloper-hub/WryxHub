/**
 * Emails allowed into `/admin`, shared by both auth implementations.
 *
 * Clerk mode also honours `publicMetadata.role === "admin"`; this list is the
 * escape hatch for accounts that only have an email. In the localStorage demo
 * (no Clerk key) it is the only way to get the admin role, because the demo
 * ships no accounts.
 */
const raw = String(
  import.meta.env.VITE_ADMIN_EMAILS ?? import.meta.env.VITE_CLERK_ADMIN_EMAILS ?? ""
);

export const ADMIN_EMAILS = raw
  .split(",")
  .map((email) => email.trim().toLowerCase())
  .filter(Boolean);

export function isAdminEmail(email?: string | null) {
  return Boolean(email && ADMIN_EMAILS.includes(email.trim().toLowerCase()));
}
