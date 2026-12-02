import { Link } from "react-router-dom";
import { PublicPage } from "@/components/PublicPage";

const PRINCIPLES = [
  {
    key: "One room, one record",
    body: "A conversation and everything that comes out of it — a call, a decision, a file — should never need to be reassembled from separate tools.",
  },
  {
    key: "Tooling should disappear",
    body: "Nobody joins a team to manage software. The interface should be quiet enough that the work is the memorable part.",
  },
  {
    key: "The assistant shows its work",
    body: "Hal is only useful if you can check it. Every summary points back at the words it came from.",
  },
];

const FACTS = [
  { label: "Started", value: "2025" },
  { label: "Built in", value: "Remote, across four time zones" },
  { label: "Focus", value: "Communication that keeps its context" },
];

export default function About() {
  return (
    <PublicPage>
      <section className="page-hero">
        <p className="eyebrow">About</p>
        <h1 className="page-h1">
          We got tired of
          <br />
          finding the meeting
        </h1>
        <p className="page-lead">
          WryxHub exists because the important part of a conversation is usually
          the part that gets scattered. A decision in a call, a file in a chat, a
          task in someone's notes — three apps, one story nobody can retell.
        </p>
      </section>

      <section className="page-sec">
        <div className="about-lede">
          <h2 className="sec-h2">So we built the room instead</h2>
          <p>
            One timeline holds the messages, the live session, the transcript,
            the decisions and the follow-ups. Not because those things are the
            same, but because they belong to the same moment — and a team should
            not have to reassemble its own history every Monday.
          </p>
          <p>
            We are deliberately not a bundle of acquisitions wearing one logo.
            The messaging, the media stack and the assistant are designed
            together, which is why going live does not feel like leaving the
            conversation.
          </p>
        </div>

        <ul className="facts">
          {FACTS.map((fact) => (
            <li key={fact.label}>
              <span>{fact.label}</span>
              <strong>{fact.value}</strong>
            </li>
          ))}
        </ul>
      </section>

      <section className="page-sec">
        <div className="page-sec-head">
          <div>
            <p className="eyebrow">What we hold to</p>
            <h2 className="sec-h2">Three rules we do not trade away</h2>
          </div>
          <p className="sec-intro">
            They are also why some features take longer than a demo makes them
            look.
          </p>
        </div>

        <div className="principles">
          {PRINCIPLES.map((principle, index) => (
            <article className="principle" key={principle.key}>
              <span className="cap-num">
                {String(index + 1).padStart(2, "0")}
              </span>
              <h3>{principle.key}</h3>
              <p>{principle.body}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="page-sec">
        <div className="cta-band">
          <div>
            <p className="eyebrow eyebrow-dark">Come in</p>
            <h2 className="band-h2">Bring the conversation with you</h2>
            <p className="band-p">
              Start a space, invite the people you already work with, and see
              what a meeting looks like when it stays in the room.
            </p>
          </div>
          <div className="band-actions">
            <Link className="cta-link on-dark" to="/create">
              Create account
            </Link>
            <Link className="cta-link outline-dark" to="/contact">
              Contact us
            </Link>
          </div>
        </div>
      </section>
    </PublicPage>
  );
}
