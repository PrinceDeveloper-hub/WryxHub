import { useState, type FormEvent } from "react";
import { PublicPage } from "@/components/PublicPage";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const ADDRESS = "hello@wryxhub.com";

type Errors = { name?: string; email?: string; message?: string };

export default function Contact() {
  const [errors, setErrors] = useState<Errors>({});
  const [mailto, setMailto] = useState<string | null>(null);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const name = String(data.get("name") ?? "").trim();
    const email = String(data.get("email") ?? "").trim();
    const message = String(data.get("message") ?? "").trim();

    const next: Errors = {};
    if (name.length < 2) next.name = "Tell us what to call you.";
    if (!EMAIL.test(email)) next.email = "Enter a valid email address.";
    if (message.length < 10) next.message = "A sentence or two is plenty.";

    setErrors(next);
    if (Object.keys(next).length > 0) {
      setMailto(null);
      return;
    }

    const subject = `WryxHub enquiry from ${name}`;
    const body = `${message}\n\n— ${name}\n${email}`;
    setMailto(
      `mailto:${ADDRESS}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`,
    );
  }

  return (
    <PublicPage>
      <section className="page-hero">
        <p className="eyebrow">Contact</p>
        <h1 className="page-h1">
          Tell us what
          <br />
          you are trying to do
        </h1>
        <p className="page-lead">
          Sales, security reviews, partnership ideas or a bug that ruined your
          morning. One human reads all of it.
        </p>
      </section>

      <section className="contact-grid">
        <div className="contact-info">
          <h2 className="sec-h2">Talk to a person</h2>
          <p className="contact-p">
            We answer within one working day. If you are evaluating WryxHub for
            a team of more than fifty, say so and we will bring the right person
            into the thread.
          </p>

          <ul className="contact-rows">
            <li>
              <span>Email</span>
              <a href={`mailto:${ADDRESS}`}>{ADDRESS}</a>
            </li>
            <li>
              <span>Pricing</span>
              <a href="/pricing">See plans</a>
            </li>
            <li>
              <span>Security</span>
              <a href={`mailto:${ADDRESS}?subject=Security%20review`}>
                Request our security pack
              </a>
            </li>
          </ul>
        </div>

        <div>
          <form className="contact-form" onSubmit={onSubmit} noValidate>
            <div className="field">
              <label htmlFor="contact-name">Your name</label>
              <input
                id="contact-name"
                name="name"
                type="text"
                autoComplete="name"
                placeholder="Ada Lovelace"
                aria-invalid={Boolean(errors.name)}
                aria-describedby={
                  errors.name ? "contact-name-error" : undefined
                }
              />
              {errors.name && (
                <p className="field-error" id="contact-name-error" role="alert">
                  {errors.name}
                </p>
              )}
            </div>

            <div className="field">
              <label htmlFor="contact-email">Email</label>
              <input
                id="contact-email"
                name="email"
                type="email"
                autoComplete="email"
                placeholder="you@company.com"
                aria-invalid={Boolean(errors.email)}
                aria-describedby={
                  errors.email ? "contact-email-error" : undefined
                }
              />
              {errors.email && (
                <p className="field-error" id="contact-email-error" role="alert">
                  {errors.email}
                </p>
              )}
            </div>

            <div className="field">
              <label htmlFor="contact-message">Message</label>
              <textarea
                id="contact-message"
                name="message"
                placeholder="What are you hoping WryxHub will fix?"
                aria-invalid={Boolean(errors.message)}
                aria-describedby={
                  errors.message ? "contact-message-error" : undefined
                }
              />
              {errors.message && (
                <p
                  className="field-error"
                  id="contact-message-error"
                  role="alert"
                >
                  {errors.message}
                </p>
              )}
            </div>

            <button className="btn-solid" type="submit">
              Write the email
            </button>

            {mailto && (
              <div className="contact-ok" role="status">
                <p>
                  Your message is ready in your mail app. If nothing opened,
                  write to{" "}
                  <a href={`mailto:${ADDRESS}`}>{ADDRESS}</a> directly.
                </p>
                <a className="cta-link" href={mailto}>
                  Open your mail app
                </a>
              </div>
            )}
          </form>
        </div>
      </section>
    </PublicPage>
  );
}
