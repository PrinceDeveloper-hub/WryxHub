import { Link } from "react-router-dom";
import { PublicPage } from "@/components/PublicPage";

const TIERS = [
  {
    name: "Free",
    price: "$0",
    unit: "forever",
    desc: "For a small team finding its rhythm.",
    features: [
      "1 space, up to 10 rooms",
      "60-minute live sessions",
      "5 meeting summaries a month",
      "2 GB shared files",
    ],
    cta: { label: "Create account", to: "/create" },
    note: "No card required.",
    featured: false,
  },
  {
    name: "Team",
    price: "$8",
    unit: "per person / month",
    desc: "For teams that meet every day and write everything down.",
    features: [
      "Unlimited spaces and rooms",
      "24-hour live sessions",
      "Unlimited summaries and transcripts",
      "100 GB shared files",
      "Roles, moderation and audit history",
      "Recording with consent",
    ],
    cta: { label: "Talk to us", to: "/contact" },
    note: "Billed annually. Cancel any time.",
    featured: true,
  },
  {
    name: "Enterprise",
    price: "Custom",
    unit: "",
    desc: "For organisations with their own rules about data.",
    features: [
      "SSO and SCIM provisioning",
      "Retention and legal hold",
      "Dedicated media infrastructure",
      "Private deployment options",
      "Named support contact",
    ],
    cta: { label: "Contact us", to: "/contact" },
    note: "Security review welcome.",
    featured: false,
  },
];

export default function Pricing() {
  return (
    <PublicPage>
      <section className="page-hero">
        <p className="eyebrow">Pricing</p>
        <h1 className="page-h1">
          Priced per person,
          <br />
          not per feature
        </h1>
        <p className="page-lead">
          Messaging, live sessions, communities and Hal are in every plan. You
          pay for seats and for the controls your organisation needs — not to
          unlock the thing you came for.
        </p>
      </section>

      <section className="page-sec">
        <div className="tiers">
          {TIERS.map((tier) => (
            <article
              className="tier"
              key={tier.name}
              data-featured={tier.featured}
            >
              <span className="tier-name">{tier.name}</span>
              <p className="tier-price">
                {tier.price}
                {tier.unit && <small>{tier.unit}</small>}
              </p>
              <p className="tier-desc">{tier.desc}</p>

              <ul className="tier-list">
                {tier.features.map((feature) => (
                  <li key={feature}>{feature}</li>
                ))}
              </ul>

              <Link
                className={
                  tier.featured ? "cta-link on-dark" : "cta-link"
                }
                to={tier.cta.to}
              >
                {tier.cta.label}
              </Link>
              <p className="tier-note">{tier.note}</p>
            </article>
          ))}
        </div>

        <p className="pricing-note">
          Running a student group, an open-source community or a nonprofit?
          Write to <a href="mailto:hello@wryxhub.com">hello@wryxhub.com</a> and
          we will sort out a plan.
        </p>
      </section>

      <section className="page-sec">
        <div className="page-sec-head">
          <div>
            <p className="eyebrow">Questions</p>
            <h2 className="sec-h2">The short answers</h2>
          </div>
        </div>

        <div className="faq">
          <div className="faq-item">
            <h3>Is there a free trial on Team?</h3>
            <p>
              Yes — fourteen days, full features, no card. If your team stops
              using it, it drops back to Free with your history intact.
            </p>
          </div>
          <div className="faq-item">
            <h3>What counts as a seat?</h3>
            <p>
              Anyone who can post or join a live session. Guests who only read
              an announcement are free.
            </p>
          </div>
          <div className="faq-item">
            <h3>Where is meeting data stored?</h3>
            <p>
              Files, recordings and transcripts stay in the region you choose,
              behind signed, short-lived links. Deleting a space deletes them.
            </p>
          </div>
          <div className="faq-item">
            <h3>Do you train AI on our conversations?</h3>
            <p>
              No. Hal processes a room to answer a request inside that room, and
              nothing is used to train models.
            </p>
          </div>
        </div>
      </section>
    </PublicPage>
  );
}
