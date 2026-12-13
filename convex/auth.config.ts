export default {
  providers: [
    {
      // Set CLERK_JWT_ISSUER_DOMAIN on the deployment (npx convex env set).
      // Falls back to the Clerk dev instance configured in .env.local.
      domain: process.env.CLERK_JWT_ISSUER_DOMAIN ?? "https://welcome-bedbug-5146.clerk.accounts.dev",
      applicationID: "convex",
    },
  ],
};
