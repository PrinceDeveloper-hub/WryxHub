import { Link, useLocation } from "react-router-dom";
import { Icon } from "@/components/Icon";

/**
 * 404 page. Uses the same dark clay tokens as the rest of WryxHub so an unknown
 * URL still looks like part of the product.
 */
export default function NotFound() {
  const { pathname } = useLocation();

  return (
    <main className="min-h-screen w-full flex items-center justify-center p-gutter-xl">
      <section className="w-full max-w-xl rounded-2xl clay-panel bg-dark-surface-container-low px-gutter-xl py-section text-center">
        <div className="mx-auto mb-gutter-lg flex h-14 w-14 items-center justify-center rounded-2xl bg-dark-primary-container text-dark-on-primary-container clay-btn-primary">
          <Icon name="link_off" size={28} />
        </div>

        <p className="text-label-sm uppercase tracking-widest text-dark-secondary">Error 404</p>
        <h1 className="mt-gutter-sm font-display text-display-lg text-dark-on-surface">
          This space doesn&apos;t exist
        </h1>
        <p className="mt-gutter-md text-body-lg text-dark-on-surface-variant">
          The link may be broken, or the page may have moved. Check the address, or head back to
          the workspace.
        </p>

        <code className="mt-gutter-lg inline-block max-w-full truncate rounded-full bg-dark-surface-container-high px-gutter-lg py-gutter-xs font-mono text-mono-sm text-dark-outline clay-inset">
          {pathname}
        </code>

        <div className="mt-gutter-xl flex flex-col sm:flex-row items-center justify-center gap-gutter-md">
          <Link
            to="/app"
            className="inline-flex w-full sm:w-auto items-center justify-center gap-gutter-sm rounded-full bg-dark-primary-container px-gutter-xl py-gutter-md text-label-lg text-dark-on-primary-container clay-btn-primary transition-colors hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-dark-primary"
          >
            <Icon name="arrow_back" size={18} />
            Back to workspace
          </Link>
          <Link
            to="/login"
            className="inline-flex w-full sm:w-auto items-center justify-center gap-gutter-sm rounded-full border border-dark-outline-variant bg-dark-surface-container px-gutter-xl py-gutter-md text-label-lg text-dark-on-surface transition-colors hover:bg-dark-surface-container-high focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-dark-primary"
          >
            Sign in
          </Link>
        </div>

        <p className="mt-gutter-lg text-body-sm text-dark-outline">
          WryxHub · One space. Every conversation.
        </p>
      </section>
    </main>
  );
}
