import { Link } from "react-router-dom";

const SOCIALS = [
  {
    label: "X",
    href: "https://x.com/wryxhub",
    path: "M17.6 3h3.3l-7.2 8.2L22 21h-6.4l-5-6.5L4.9 21H1.6l7.7-8.8L1.4 3h6.5l4.6 6.1L17.6 3Zm-1.1 16h1.8L6.4 4.9H4.5L16.5 19Z",
  },
  {
    label: "GitHub",
    href: "https://github.com/wryxhub",
    path: "M12 2C6.48 2 2 6.58 2 12.25c0 4.53 2.87 8.37 6.84 9.72.5.1.68-.22.68-.49v-1.7c-2.78.62-3.37-1.37-3.37-1.37-.45-1.18-1.1-1.5-1.1-1.5-.9-.63.07-.62.07-.62 1 .07 1.53 1.05 1.53 1.05.88 1.55 2.3 1.1 2.86.84.09-.65.35-1.1.63-1.35-2.22-.26-4.56-1.14-4.56-5.06 0-1.12.39-2.03 1.03-2.75-.1-.26-.45-1.3.1-2.7 0 0 .84-.28 2.75 1.05a9.4 9.4 0 0 1 5 0c1.9-1.33 2.74-1.05 2.74-1.05.55 1.4.2 2.44.1 2.7.64.72 1.03 1.63 1.03 2.75 0 3.93-2.34 4.8-4.57 5.05.36.32.68.94.68 1.9v2.82c0 .27.18.6.69.49A10.02 10.02 0 0 0 22 12.25C22 6.58 17.52 2 12 2Z",
  },
  {
    label: "LinkedIn",
    href: "https://www.linkedin.com/company/wryxhub",
    path: "M4.98 3.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5ZM3 9h4v12H3V9Zm6 0h3.8v1.7h.05c.53-1 1.83-2.05 3.77-2.05 4.03 0 4.78 2.65 4.78 6.1V21h-4v-5.3c0-1.27-.02-2.9-1.77-2.9-1.77 0-2.04 1.38-2.04 2.8V21H9V9Z",
  },
];

const COLUMNS = [
  {
    title: "Product",
    links: [
      { label: "Overview", to: "/product" },
      { label: "Capabilities", to: "/product#capabilities" },
      { label: "Live rooms", to: "/product#live" },
      { label: "Intelligence", to: "/product#intelligence" },
    ],
  },
  {
    title: "Company",
    links: [
      { label: "About", to: "/about" },
      { label: "Pricing", to: "/pricing" },
      { label: "Contact", to: "/contact" },
    ],
  },
  {
    title: "Start",
    links: [
      { label: "Join WryxHub", to: "/join" },
      { label: "Create account", to: "/create" },
      { label: "Home", to: "/" },
    ],
  },
];

export function SiteFooter() {
  return (
    <footer className="site-foot">
      <div className="foot-top">
        <div>
          <Link to="/" className="brand brand-light" aria-label="WryxHub home">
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

          <p className="foot-tag">One Space. Every Conversation.</p>

          <div className="foot-socials">
            {SOCIALS.map((social) => (
              <a
                key={social.label}
                href={social.href}
                className="foot-social"
                target="_blank"
                rel="noreferrer noopener"
                aria-label={`WryxHub on ${social.label}`}
              >
                <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
                  <path d={social.path} fill="currentColor" />
                </svg>
              </a>
            ))}
          </div>
        </div>

        <nav className="foot-cols" aria-label="Footer">
          {COLUMNS.map((column) => (
            <div className="foot-col" key={column.title}>
              <h4>{column.title}</h4>
              <ul>
                {column.links.map((link) => (
                  <li key={link.label}>
                    <Link to={link.to}>{link.label}</Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
      </div>

      <div className="foot-bottom">
        <span>© 2026 WryxHub</span>
        <span>Built for teams who talk for a living.</span>
      </div>
    </footer>
  );
}
